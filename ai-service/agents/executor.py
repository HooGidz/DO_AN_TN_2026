import json
import logging
import math
import re
import time

import requests

from agents.action_plan import (
    ACTION_TYPES,
    MAX_ACTIONS_PER_REQUEST,
    confidence_allows_actions,
    normalize_product_identifier,
)
from tools.backend_client import (
    InvalidBackendResponseError,
    ProductSearchTooBroadError,
    RecommendationSearchTooBroadError,
    UnsupportedCatalogFilterError,
    UnsupportedRecommendationFilterError,
    get_order,
    get_product_detail,
    recommend_products,
    search_catalog,
    search_products_for_detail,
    search_services,
)
from tools.qdrant_config import (
    QdrantConfigurationError,
    is_trusted_source_url,
    is_valid_iso_date,
)
from tools.qdrant_search import QdrantSearchError, search_skincare

logger = logging.getLogger("ai_service.executor")

_NON_TOOL_ACTIONS = {"llm_fallback", "reply_template"}
_LEGACY_TYPES = {
    "search_products": "products",
    "search_services": "services",
    "recommend_products": "recommendation",
    "get_order": "order",
    "get_product_detail": "product_detail",
    "search_skincare_knowledge": "skincare_knowledge",
}
_PRODUCT_DETAIL_FIELDS = (
    "name",
    "brandname",
    "price",
    "pricesale",
    "size",
    "unit",
    "skintype",
    "ingredients",
    "productfunction",
    "usageguide",
    "description",
)


class Executor:
    def execute(self, plan: dict, authorization: str | None = None) -> dict:
        if not isinstance(plan, dict):
            return self._plan_error("Kế hoạch thực thi không hợp lệ.")

        legacy_action = plan.get("action")
        if legacy_action == "require_auth":
            return self._empty_result(
                "unauthorized",
                legacy_action,
                plan.get("clarification_message", "Bạn cần đăng nhập."),
            )

        if plan.get("requires_clarification"):
            self._set_pending_status(plan.get("actions"), "skipped")
            return self._empty_result("idle", legacy_action)

        if "actions" not in plan:
            if isinstance(legacy_action, str) and legacy_action in _NON_TOOL_ACTIONS:
                return self._empty_result("success", legacy_action)
            if not isinstance(legacy_action, str) or legacy_action not in ACTION_TYPES:
                return self._action_error(
                    {
                        "action_id": "legacy-action",
                        "action_type": str(legacy_action or "unknown"),
                    },
                    "ACTION_NOT_ALLOWED",
                    "Action không nằm trong allowlist.",
                )
            plan = dict(plan)
            plan["actions"] = [
                {
                    "action_id": "legacy-action",
                    "action_type": legacy_action,
                    "source_intent": plan.get("primary_intent", plan.get("intent", "")),
                    "tool_name": ACTION_TYPES[legacy_action]["tool_name"],
                    "arguments": plan.get("tool_args", {}),
                    "required": True,
                    "status": "pending",
                }
            ]

        actions = plan.get("actions")
        if not isinstance(actions, list):
            return self._plan_error("Danh sách actions không hợp lệ.")
        if not actions:
            if isinstance(legacy_action, str) and legacy_action in _NON_TOOL_ACTIONS:
                return self._empty_result("success", legacy_action)
            return self._action_error(
                {
                    "action_id": "empty-action-plan",
                    "action_type": str(legacy_action or "unknown"),
                },
                "INVALID_PLAN",
                "Action plan không có action hợp lệ.",
            )
        if len(actions) > MAX_ACTIONS_PER_REQUEST:
            rejected = []
            for action in actions:
                self._set_action_status(action, "rejected")
                rejected.append(
                    self._action_result(
                        action,
                        success=False,
                        error_code="ACTION_LIMIT_EXCEEDED",
                        error_message="Request vượt quá giới hạn số action.",
                        duration_ms=0,
                    )
                )
            return self._aggregate_result(plan, rejected)

        if not confidence_allows_actions(plan.get("confidence")):
            rejected = []
            for action in actions:
                self._set_action_status(action, "rejected")
                rejected.append(
                    self._action_result(
                        action,
                        success=False,
                        error_code="LOW_CONFIDENCE",
                        error_message="Chưa đủ độ tin cậy để thực thi action.",
                        duration_ms=0,
                    )
                )
            return self._aggregate_result(plan, rejected)

        primary_intent = str(
            plan.get("primary_intent") or plan.get("intent") or ""
        ).strip().upper()
        secondary_intents = plan.get("secondary_intents", [])
        if not isinstance(secondary_intents, list):
            secondary_intents = []
        plan_intents = {primary_intent}
        plan_intents.update(
            str(intent).strip().upper()
            for intent in secondary_intents
            if isinstance(intent, str)
        )

        results = []
        seen_ids = set()
        seen_calls = set()
        for action in actions:
            action_id = action.get("action_id") if isinstance(action, dict) else None
            if not isinstance(action_id, str) or not action_id.strip():
                results.append(
                    self._action_error(
                        action,
                        "INVALID_ACTION",
                        "Action thiếu action_id hợp lệ.",
                    )
                )
                self._set_action_status(action, "rejected")
                continue
            action_id = action_id.strip()
            if action_id in seen_ids:
                results.append(
                    self._action_error(
                        action,
                        "DUPLICATE_ACTION_ID",
                        "Action ID bị trùng.",
                    )
                )
                self._set_action_status(action, "rejected")
                continue
            seen_ids.add(action_id)

            error = self._validate_action(action, plan_intents, authorization)
            if error is not None:
                code, message = error
                results.append(self._action_error(action, code, message))
                self._set_action_status(action, "rejected")
                continue

            fingerprint = (
                action["tool_name"],
                json.dumps(
                    action["arguments"],
                    sort_keys=True,
                    separators=(",", ":"),
                    ensure_ascii=False,
                ),
            )
            if fingerprint in seen_calls:
                self._set_action_status(action, "skipped_duplicate")
                continue
            seen_calls.add(fingerprint)

            result = self._execute_action(action, authorization)
            results.append(result)
            self._set_action_status(
                action,
                "succeeded" if result["success"] else "failed",
            )

        return self._aggregate_result(plan, results)

    @staticmethod
    def _validate_action(action, plan_intents, authorization):
        if not isinstance(action, dict):
            return "INVALID_ACTION", "Action không hợp lệ."

        action_type = action.get("action_type")
        if not isinstance(action_type, str):
            return "ACTION_NOT_ALLOWED", "Action không nằm trong allowlist."
        action_spec = ACTION_TYPES.get(action_type)
        if action_spec is None:
            return "ACTION_NOT_ALLOWED", "Action không nằm trong allowlist."
        if action.get("tool_name") != action_spec["tool_name"]:
            return "ACTION_NOT_ALLOWED", "Tool không khớp với action được phép."

        source_intent = action.get("source_intent")
        if (
            not isinstance(source_intent, str)
            or source_intent.strip().upper() not in action_spec["source_intents"]
            or source_intent.strip().upper() not in plan_intents
        ):
            return "ACTION_NOT_ALLOWED", "Intent nguồn không được phép cho action này."
        if not isinstance(action.get("required"), bool):
            return "INVALID_ACTION", "Trường required không hợp lệ."
        if action.get("status") != "pending":
            return "ACTION_NOT_PENDING", "Action không ở trạng thái chờ thực thi."

        arguments = action.get("arguments")
        if not isinstance(arguments, dict):
            return "INVALID_ARGUMENTS", "Arguments phải là object."

        if action_type in {"search_products", "search_services"}:
            allowed_arguments = {"query", "entities"}
            if action_type == "search_products":
                allowed_arguments.add("criteria")
            if set(arguments) - allowed_arguments:
                return "INVALID_ARGUMENTS", "Arguments tìm kiếm chứa trường không hỗ trợ."
            query = arguments.get("query")
            entities = arguments.get("entities", {})
            if not isinstance(query, str) or not query.strip():
                return "INVALID_ARGUMENTS", "Thiếu nội dung tìm kiếm."
            if not isinstance(entities, dict):
                return "INVALID_ARGUMENTS", "Entities không hợp lệ."
            if action_type == "search_products" and "criteria" in arguments:
                error = Executor._validate_product_search_criteria(
                    arguments["criteria"]
                )
                if error:
                    return "INVALID_ARGUMENTS", error
        elif action_type == "get_order":
            if set(arguments) != {"order_id"}:
                return "INVALID_ARGUMENTS", "Tra cứu đơn chỉ nhận order_id."
            order_id = arguments.get("order_id")
            if not isinstance(order_id, (str, int)) or isinstance(order_id, bool):
                return "INVALID_ARGUMENTS", "Mã đơn hàng không hợp lệ."
            if not re.fullmatch(r"[1-9][0-9]*", str(order_id).strip()):
                return "INVALID_ARGUMENTS", "Mã đơn hàng không hợp lệ."
            if not Executor._has_bearer_token(authorization):
                return "AUTH_REQUIRED", "Vui lòng đăng nhập để tra cứu đơn hàng."
        elif action_type == "get_product_detail":
            if set(arguments) - {"query", "lookup_type", "brand"}:
                return "INVALID_ARGUMENTS", "Tra cứu chi tiết có arguments không hỗ trợ."
            query = arguments.get("query")
            lookup_type = arguments.get("lookup_type")
            if (
                not isinstance(query, str)
                or not query.strip()
                or len(query.strip()) > 200
            ):
                return "INVALID_ARGUMENTS", "Tên hoặc mã sản phẩm không hợp lệ."
            if not isinstance(lookup_type, str) or lookup_type not in {
                "name",
                "sku",
                "barcode",
                "code",
            }:
                return "INVALID_ARGUMENTS", "Loại tra cứu sản phẩm không hợp lệ."
            brand = arguments.get("brand")
            if brand is not None and (
                not isinstance(brand, str)
                or not brand.strip()
                or len(brand.strip()) > 100
            ):
                return "INVALID_ARGUMENTS", "Thương hiệu không hợp lệ."
            arguments["query"] = query.strip()
            if isinstance(brand, str):
                arguments["brand"] = brand.strip()
        elif action_type == "recommend_products":
            expected_arguments = {
                "query",
                "skin_type",
                "product_category",
                "brand",
                "min_price",
                "max_price",
                "other_constraints",
            }
            if set(arguments) != expected_arguments:
                return "INVALID_ARGUMENTS", "Arguments đề xuất sản phẩm không hợp lệ."
            query = arguments.get("query")
            if not isinstance(query, str) or not query.strip() or len(query) > 1000:
                return "INVALID_ARGUMENTS", "Thiếu nội dung yêu cầu đề xuất."
            for field in ("skin_type", "product_category", "brand"):
                value = arguments.get(field)
                if value is not None and (
                    not isinstance(value, str)
                    or not value.strip()
                    or len(value) > 100
                ):
                    return "INVALID_ARGUMENTS", "Tiêu chí đề xuất không hợp lệ."
            prices = []
            for field in ("min_price", "max_price"):
                value = arguments.get(field)
                if value is not None and (
                    isinstance(value, bool)
                    or not isinstance(value, (int, float))
                    or not math.isfinite(float(value))
                    or value < 0
                ):
                    return "INVALID_ARGUMENTS", "Ngân sách đề xuất không hợp lệ."
                prices.append(value)
            if (
                prices[0] is not None
                and prices[1] is not None
                and prices[0] > prices[1]
            ):
                return "INVALID_ARGUMENTS", "Khoảng ngân sách đề xuất không hợp lệ."
            constraints = arguments.get("other_constraints")
            allowed_constraint_types = {
                "ingredient",
                "skin_concern",
                "product_function",
            }
            if not isinstance(constraints, list) or len(constraints) > 12:
                return "INVALID_ARGUMENTS", "Các tiêu chí chưa hỗ trợ không hợp lệ."
            for constraint in constraints:
                if (
                    not isinstance(constraint, dict)
                    or set(constraint) != {"type", "values"}
                    or not isinstance(constraint.get("type"), str)
                    or constraint.get("type") not in allowed_constraint_types
                    or not isinstance(constraint.get("values"), list)
                    or not constraint["values"]
                    or len(constraint["values"]) > 8
                    or any(
                        not isinstance(value, str)
                        or not value.strip()
                        or len(value) > 100
                        for value in constraint["values"]
                    )
                ):
                    return "INVALID_ARGUMENTS", "Các tiêu chí chưa hỗ trợ không hợp lệ."
            arguments["query"] = query.strip()
        elif action_type == "search_skincare_knowledge":
            if set(arguments) != {"query"}:
                return "INVALID_ARGUMENTS", "Arguments tra cứu kiến thức không hợp lệ."
            query = arguments.get("query")
            if (
                not isinstance(query, str)
                or not query.strip()
                or len(query.strip()) > 1000
            ):
                return "INVALID_ARGUMENTS", "Câu hỏi chăm sóc da không hợp lệ."
            arguments["query"] = query.strip()

        try:
            json.dumps(arguments, sort_keys=True, ensure_ascii=False)
        except (TypeError, ValueError):
            return "INVALID_ARGUMENTS", "Arguments không thể tuần tự hóa."
        return None

    @staticmethod
    def _has_bearer_token(authorization):
        if not isinstance(authorization, str):
            return False
        parts = authorization.strip().split()
        return len(parts) == 2 and parts[0].lower() == "bearer" and bool(parts[1])

    @staticmethod
    def _validate_product_search_criteria(criteria):
        allowed = {
            "product_category",
            "brand",
            "skin_type",
            "min_price",
            "max_price",
            "ingredients",
            "product_functions",
            "skin_concerns",
            "excluded_ingredients",
            "excluded_product_functions",
            "search_text",
        }
        if not isinstance(criteria, dict) or set(criteria) - allowed:
            return "Bộ lọc sản phẩm chứa trường không hỗ trợ."
        for field in ("product_category", "brand", "skin_type", "search_text"):
            value = criteria.get(field)
            if value is not None and (
                not isinstance(value, str)
                or not value.strip()
                or len(value) > (160 if field == "search_text" else 100)
            ):
                return "Tiêu chí tìm kiếm sản phẩm không hợp lệ."
        prices = []
        for field in ("min_price", "max_price"):
            value = criteria.get(field)
            if value is not None and (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(float(value))
                or value < 0
            ):
                return "Mức giá tìm kiếm không hợp lệ."
            prices.append(value)
        if (
            prices[0] is not None
            and prices[1] is not None
            and prices[0] > prices[1]
        ):
            return "Khoảng giá tìm kiếm không hợp lệ."
        for field in (
            "ingredients",
            "product_functions",
            "skin_concerns",
            "excluded_ingredients",
            "excluded_product_functions",
        ):
            values = criteria.get(field)
            if values is not None and (
                not isinstance(values, list)
                or not values
                or len(values) > 8
                or any(
                    not isinstance(value, str)
                    or not value.strip()
                    or len(value) > 100
                    for value in values
                )
            ):
                return "Tiêu chí thành phần hoặc công dụng không hợp lệ."
        if not any(
            value is not None and value != []
            for value in criteria.values()
        ):
            return "Thiếu tiêu chí tìm kiếm sản phẩm hữu ích."
        return None

    def _execute_action(self, action, authorization):
        started = time.perf_counter()
        action_type = action["action_type"]
        arguments = action["arguments"]
        detail_lookup_started = False
        try:
            if action_type == "search_products":
                if "criteria" in arguments:
                    data = search_catalog(
                        arguments["query"].strip(),
                        arguments["criteria"],
                    )
                else:
                    data = search_catalog(arguments["query"].strip())
                if (
                    not isinstance(data, dict)
                    or not isinstance(data.get("items"), list)
                    or any(not isinstance(item, dict) for item in data["items"])
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống sản phẩm trả về dữ liệu không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
                data = {
                    key: data[key]
                    for key in (
                        "items",
                        "product_type",
                        "attributes",
                        "search_text",
                        "match_type",
                        "clarification_required",
                        "total_candidates",
                        "matched_count",
                        "unverified_filter_count",
                        "applied_filters",
                        "criteria",
                    )
                    if key in data
                }
            elif action_type == "recommend_products":
                data = recommend_products(**arguments)
                if (
                    not isinstance(data, dict)
                    or not isinstance(data.get("items"), list)
                    or any(
                        not isinstance(item, dict)
                        or not isinstance(item.get("product"), dict)
                        or not isinstance(item["product"].get("name"), str)
                        or not item["product"]["name"].strip()
                        or not isinstance(item.get("matched_preferences"), list)
                        or any(
                            not isinstance(preference, str)
                            or preference not in {"brand", "skin_type"}
                            for preference in item["matched_preferences"]
                        )
                        for item in data["items"]
                    )
                    or not isinstance(data.get("applied_filters"), dict)
                    or not isinstance(data.get("unresolved_preferences"), list)
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống sản phẩm trả về dữ liệu đề xuất không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
            elif action_type == "search_services":
                data = search_services(arguments["query"].strip())
                if not isinstance(data, list):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống dịch vụ trả về dữ liệu không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
            elif action_type == "get_product_detail":
                candidates = search_products_for_detail(
                    arguments["query"],
                    lookup_type=arguments["lookup_type"],
                    brand=arguments.get("brand"),
                )
                if not isinstance(candidates, list) or any(
                    not isinstance(candidate, dict) for candidate in candidates
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống tìm kiếm sản phẩm trả về dữ liệu không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
                if not candidates:
                    return self._action_result(
                        action,
                        False,
                        error_code="NOT_FOUND",
                        error_message=(
                            "Chưa tìm thấy sản phẩm phù hợp. Bạn có thể thử tên sản phẩm "
                            "hoặc thông tin khác."
                        ),
                        duration_ms=self._elapsed_ms(started),
                    )
                if len(candidates) > 1:
                    preview_fields = (
                        "name",
                        "brandname",
                        "size",
                        "unit",
                        "price",
                        "pricesale",
                    )
                    return self._action_result(
                        action,
                        False,
                        data={
                            "candidates": [
                                {
                                    field: candidate[field]
                                    for field in preview_fields
                                    if field in candidate
                                }
                                for candidate in candidates[:5]
                            ],
                            "candidate_count": len(candidates),
                        },
                        error_code="AMBIGUOUS_PRODUCT",
                        error_message="Có nhiều sản phẩm phù hợp với thông tin đã nhập.",
                        duration_ms=self._elapsed_ms(started),
                    )

                candidate = candidates[0]
                identifier = normalize_product_identifier(candidate.get("alias"))
                if identifier is None:
                    product_id = candidate.get("product_id")
                    identifier = normalize_product_identifier(
                        str(product_id) if product_id is not None else None
                    )
                if identifier is None or not isinstance(candidate.get("name"), str):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Kết quả tìm kiếm thiếu thông tin định danh sản phẩm.",
                        duration_ms=self._elapsed_ms(started),
                    )

                detail_lookup_started = True
                response_data = get_product_detail(identifier)
                if response_data is None:
                    return self._action_result(
                        action,
                        False,
                        error_code="NOT_FOUND",
                        error_message=(
                            "Sản phẩm tìm thấy không còn khả dụng để lấy chi tiết. "
                            "Bạn thử tìm lại giúp mình nhé."
                        ),
                        duration_ms=self._elapsed_ms(started),
                    )
                if (
                    not isinstance(response_data, dict)
                    or response_data.get("success") is not True
                    or not isinstance(response_data.get("data"), dict)
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống sản phẩm trả về dữ liệu chi tiết không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )

                detail_data = response_data["data"]
                product = detail_data.get("product")
                related_products = detail_data.get("relatedProducts")
                clinic_services = detail_data.get("clinicServices")
                if (
                    not isinstance(product, dict)
                    or not product
                    or not isinstance(product.get("name"), str)
                    or not product["name"].strip()
                    or not isinstance(related_products, list)
                    or not isinstance(clinic_services, list)
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống sản phẩm trả về dữ liệu chi tiết không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
                expected_product_id = candidate.get("product_id")
                returned_product_id = product.get("product_id")
                if expected_product_id is not None and returned_product_id is not None:
                    same_product = str(expected_product_id) == str(returned_product_id)
                else:
                    candidate_alias = candidate.get("alias")
                    returned_alias = product.get("alias")
                    same_product = (
                        isinstance(candidate_alias, str)
                        and isinstance(returned_alias, str)
                        and candidate_alias == returned_alias
                    )
                if not same_product:
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message=(
                            "Chi tiết trả về không khớp với sản phẩm đã tìm thấy."
                        ),
                        duration_ms=self._elapsed_ms(started),
                    )
                safe_product = {
                    field: product[field]
                    for field in _PRODUCT_DETAIL_FIELDS
                    if field in product
                }
                if not safe_product:
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống sản phẩm trả về dữ liệu chi tiết không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
                safe_related_products = [
                    {"name": item["name"]}
                    for item in related_products
                    if isinstance(item, dict)
                    and isinstance(item.get("name"), str)
                    and item["name"].strip()
                ]
                data = {
                    "product": safe_product,
                    "relatedProducts": safe_related_products,
                }
            elif action_type == "search_skincare_knowledge":
                data = search_skincare(arguments["query"], limit=5)
                if not isinstance(data, list) or any(
                    not isinstance(item, dict)
                    or not isinstance(item.get("content"), str)
                    or not item["content"].strip()
                    or not isinstance(item.get("title"), str)
                    or not isinstance(item.get("document_id"), str)
                    or isinstance(item.get("score"), bool)
                    or not isinstance(item.get("score"), (int, float))
                    or not math.isfinite(float(item.get("score")))
                    or not isinstance(item.get("sources"), list)
                    or not any(
                        isinstance(source, dict)
                        and isinstance(source.get("source_name"), str)
                        and source["source_name"].strip()
                        and is_trusted_source_url(source.get("source_url"))
                        and is_valid_iso_date(source.get("accessed_at"))
                        for source in item.get("sources", [])
                    )
                    for item in data
                ):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_KNOWLEDGE_RESPONSE",
                        error_message="Kho kiến thức trả về dữ liệu không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
            else:
                data = get_order(
                    str(arguments["order_id"]).strip(),
                    authorization=authorization.strip(),
                )
                if data is not None and not isinstance(data, dict):
                    return self._action_result(
                        action,
                        False,
                        error_code="INVALID_BACKEND_RESPONSE",
                        error_message="Hệ thống đơn hàng trả về dữ liệu không hợp lệ.",
                        duration_ms=self._elapsed_ms(started),
                    )
            return self._action_result(
                action,
                True,
                data=data,
                duration_ms=self._elapsed_ms(started),
            )
        except RecommendationSearchTooBroadError:
            return self._action_result(
                action,
                False,
                error_code="TOO_MANY_MATCHES",
                error_message=(
                    "Có quá nhiều sản phẩm để xếp hạng an toàn. Bạn thử bổ sung "
                    "danh mục hoặc ngân sách cụ thể hơn nhé."
                ),
                duration_ms=self._elapsed_ms(started),
            )
        except UnsupportedRecommendationFilterError:
            return self._action_result(
                action,
                False,
                error_code="UNSUPPORTED_FILTER",
                error_message=(
                    "Chưa thể xác minh danh mục này trong bộ lọc sản phẩm. "
                    "Bạn kiểm tra lại tên danh mục giúp mình nhé."
                ),
                duration_ms=self._elapsed_ms(started),
            )
        except UnsupportedCatalogFilterError:
            return self._action_result(
                action,
                False,
                error_code="UNSUPPORTED_FILTER",
                error_message=(
                    "Mình chưa xác minh được danh mục, thương hiệu hoặc loại da "
                    "trong bộ lọc hiện có. Bạn chọn lại tiêu chí giúp mình nhé."
                ),
                duration_ms=self._elapsed_ms(started),
            )
        except ProductSearchTooBroadError:
            return self._action_result(
                action,
                False,
                error_code="TOO_MANY_MATCHES",
                error_message=(
                    "Có quá nhiều kết quả để xác định chính xác. Bạn cho mình tên "
                    "sản phẩm cụ thể hơn nhé."
                ),
                duration_ms=self._elapsed_ms(started),
            )
        except InvalidBackendResponseError:
            return self._action_result(
                action,
                False,
                error_code="INVALID_BACKEND_RESPONSE",
                error_message="Hệ thống sản phẩm trả về dữ liệu không hợp lệ.",
                duration_ms=self._elapsed_ms(started),
            )
        except (QdrantSearchError, QdrantConfigurationError) as exc:
            logger.warning(
                "Skincare knowledge action failed (%s)",
                type(exc).__name__,
            )
            return self._action_result(
                action,
                False,
                error_code="KNOWLEDGE_UNAVAILABLE",
                error_message=(
                    "Kho kiến thức chăm sóc da hiện chưa truy cập được; "
                    "mình chưa thể xác minh thông tin này."
                ),
                duration_ms=self._elapsed_ms(started),
            )
        except requests.HTTPError as exc:
            status_code = exc.response.status_code if exc.response is not None else None
            if status_code in {401, 403} and action_type == "get_order":
                code, message = "AUTH_REQUIRED", "Vui lòng đăng nhập để tra cứu đơn hàng."
            elif status_code == 404 and action_type == "get_product_detail" and detail_lookup_started:
                code, message = (
                    "NOT_FOUND",
                    "Không tìm thấy chi tiết sản phẩm vừa tra cứu. Bạn thử tìm lại nhé.",
                )
            elif (
                status_code is not None
                and status_code >= 500
                and action_type == "search_products"
            ):
                code, message = (
                    "BACKEND_UNAVAILABLE",
                    "Hệ thống dữ liệu sản phẩm hiện chưa phản hồi được. Vui lòng thử lại sau.",
                )
            elif status_code == 404:
                code, message = "BACKEND_REJECTED", "Hệ thống từ chối yêu cầu."
            else:
                code, message = "BACKEND_REJECTED", "Hệ thống từ chối yêu cầu."
            return self._action_result(
                action,
                False,
                error_code=code,
                error_message=message,
                duration_ms=self._elapsed_ms(started),
            )
        except requests.RequestException:
            return self._action_result(
                action,
                False,
                error_code="BACKEND_UNAVAILABLE",
                error_message="Chưa thể kết nối tới hệ thống dữ liệu.",
                duration_ms=self._elapsed_ms(started),
            )
        except Exception as exc:
            logger.error(
                "Action %s failed (%s)",
                action.get("action_id", "unknown"),
                type(exc).__name__,
            )
            return self._action_result(
                action,
                False,
                error_code="INTERNAL_ACTION_ERROR",
                error_message="Không thể hoàn tất yêu cầu này lúc này.",
                duration_ms=self._elapsed_ms(started),
            )

    @staticmethod
    def _elapsed_ms(started):
        return max(0, int((time.perf_counter() - started) * 1000))

    @staticmethod
    def _set_pending_status(actions, status):
        if isinstance(actions, list):
            for action in actions:
                Executor._set_action_status(action, status)

    @staticmethod
    def _set_action_status(action, status):
        if isinstance(action, dict):
            action["status"] = status

    @staticmethod
    def _action_result(
        action,
        success,
        data=None,
        error_code=None,
        error_message=None,
        duration_ms=0,
    ):
        action = action if isinstance(action, dict) else {}
        action_id = action.get("action_id", "")
        action_type = action.get("action_type", "unknown")
        return {
            "action_id": action_id if isinstance(action_id, str) else "",
            "action_type": action_type if isinstance(action_type, str) else "unknown",
            "success": bool(success),
            "data": data,
            "error_code": error_code,
            "error_message": error_message,
            "duration_ms": duration_ms,
        }

    @classmethod
    def _action_error(cls, action, error_code, error_message):
        return cls._action_result(
            action,
            success=False,
            error_code=error_code,
            error_message=error_message,
        )

    def _aggregate_result(self, plan, results):
        successes = [result for result in results if result["success"]]
        failures = [result for result in results if not result["success"]]
        if successes and failures:
            status = "partial_success"
        elif successes:
            status = "success"
        elif failures:
            status = (
                "unauthorized"
                if all(result["error_code"] == "AUTH_REQUIRED" for result in failures)
                else "error"
            )
        else:
            status = "idle"

        first_result = results[0] if results else {}
        first_type = first_result.get("action_type")
        first_data = first_result.get("data") if first_result.get("success") else None
        legacy_data = first_data
        product_type = None
        attributes = []
        if first_type == "search_products" and isinstance(first_data, dict):
            legacy_data = first_data.get("items", [])
            product_type = first_data.get("product_type")
            attributes = first_data.get("attributes", [])

        result = {
            "status": status,
            "actions": results,
            "data": legacy_data,
            "type": (
                _LEGACY_TYPES.get(
                    first_type,
                    plan.get("action")
                    if isinstance(plan.get("action"), str)
                    else "none",
                )
                if isinstance(first_type, str)
                else "none"
            ),
            "product_type": product_type,
            "attributes": attributes,
        }
        if failures:
            result["message"] = failures[0]["error_message"]
            result["error_code"] = failures[0]["error_code"]
        return result

    def _empty_result(self, status, action, message=None):
        result = {
            "status": status,
            "actions": [],
            "data": None,
            "type": action or "none",
            "product_type": None,
            "attributes": [],
        }
        if message:
            result["message"] = message
        return result

    def _plan_error(self, message):
        return {
            "status": "error",
            "actions": [
                {
                    "action_id": "plan",
                    "action_type": "unknown",
                    "success": False,
                    "data": None,
                    "error_code": "INVALID_PLAN",
                    "error_message": message,
                    "duration_ms": 0,
                }
            ],
            "data": None,
            "type": "none",
            "message": message,
        }
