import json
import math
import re
import unicodedata
from typing import Dict, Any, Optional

from agents.action_plan import (
    ACTION_TYPES,
    INTENT_ACTIONS,
    MAX_ACTIONS_PER_REQUEST,
    confidence_allows_actions,
    normalize_confidence,
)

CONVERSATIONAL_INTENTS = {"GREETING", "GENERAL_QUERY"}
AUTH_REQUIRED_ORDER_INTENTS = {"ORDER.CANCEL", "ORDER.TRACK", "ORDER_CANCEL", "ORDER_TRACK"}
ORDER_INTENTS = AUTH_REQUIRED_ORDER_INTENTS | {"ORDER.RETURN", "ORDER_RETURN"}
SKINCARE_INTENTS = {"SKINCARE.ADVICE", "SKINCARE.ROUTINE", "SKINCARE.CONCERN"}
FAQ_INTENTS = {"FAQ.SHIPPING", "FAQ.POLICY", "FAQ.PAYMENT", "FAQ.GENERAL"}
_PRODUCT_QUERY_TOKEN = re.compile(r"[^\W_]+(?:[._-][^\W_]+)*", re.UNICODE)
_PRODUCT_QUERY_STOP_WORDS = {
    "cho", "toi", "minh", "em", "anh", "chi", "xem", "thong", "tin",
    "chi", "tiet", "san", "pham", "muon", "tim", "biet", "giup", "voi",
    "nhe", "a", "shop", "co", "gi", "nhu", "the", "nao", "ve", "cua",
    "la", "loai", "thu", "nhat", "nhi", "hai", "ba", "tu", "bon", "nam",
    "sau", "bay", "tam", "chin", "muoi", "mot", "nay", "do", "hop", "da",
    "nhay", "cam", "khong", "tot", "first", "second", "one",
    "other", "third", "fourth", "fifth", "please", "show", "me", "tell",
    "what", "is", "about",
    "sku", "barcode", "ma", "vach", "product", "id", "alias", "detail",
    "information",
}


def _fold_product_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value)
    without_marks = "".join(
        char for char in decomposed if unicodedata.category(char) != "Mn"
    )
    return without_marks.replace("đ", "d").replace("Đ", "d").casefold()


def _entity_values(value) -> list[str]:
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    if isinstance(value, list):
        return list(dict.fromkeys(
            item.strip()
            for item in value
            if isinstance(item, str) and item.strip()
        ))
    return []


def _remove_entity_phrases(tokens: list[str], values: list[str]) -> list[str]:
    folded_tokens = [_fold_product_text(token) for token in tokens]
    removed = set()
    for value in values:
        phrase_tokens = [
            _fold_product_text(token)
            for token in _PRODUCT_QUERY_TOKEN.findall(value)
        ]
        if not phrase_tokens:
            continue
        width = len(phrase_tokens)
        for start in range(len(folded_tokens) - width + 1):
            if folded_tokens[start : start + width] == phrase_tokens:
                removed.update(range(start, start + width))
    return [token for index, token in enumerate(tokens) if index not in removed]


def _product_detail_query(message: str, entities: dict) -> str:
    tokens = _PRODUCT_QUERY_TOKEN.findall(str(message or ""))
    without_brand = _remove_entity_phrases(
        tokens, _entity_values(entities.get("brand"))
    )
    category_values = _entity_values(entities.get("product_category"))
    without_category = _remove_entity_phrases(without_brand, category_values)
    distinguishing_tokens = [
        token for token in without_category
        if _fold_product_text(token) not in _PRODUCT_QUERY_STOP_WORDS
    ]
    if any(
        len(_fold_product_text(token)) >= 3 or any(char.isdigit() for char in token)
        for token in distinguishing_tokens
    ):
        return " ".join(distinguishing_tokens)

    query_tokens = [
        token for token in without_brand
        if _fold_product_text(token) not in _PRODUCT_QUERY_STOP_WORDS
    ]
    if query_tokens:
        if any(
            len(_fold_product_text(token)) >= 3 or any(char.isdigit() for char in token)
            for token in query_tokens
        ) or _entity_values(entities.get("product_category")):
            return " ".join(query_tokens)
    fallback = _entity_values(entities.get("brand")) or _entity_values(
        entities.get("product_category")
    )
    return fallback[0] if len(fallback) == 1 else ""


def _product_lookup_type(message: str, query: str) -> str:
    folded = _fold_product_text(str(message or ""))
    if re.search(r"\b(?:barcode|ma\s*vach)\b", folded):
        return "barcode"
    if re.search(r"\bsku\b", folded):
        return "sku"
    if re.fullmatch(r"[a-z0-9._-]{6,}", query, flags=re.IGNORECASE) and any(
        char.isdigit() for char in query
    ):
        return "code"
    return "name"


class Orchestrator:
    def orchestrate(
        self,
        intent_result: Any,
        message: str = "",
        customer_id: Optional[str] = None,
        context: Optional[Dict[str, Any]] = None,
    ) -> dict:
        if hasattr(intent_result, "intent"):
            normalized_intent = str(intent_result.intent or "UNKNOWN").strip().upper()
            entities = getattr(intent_result, "entities", {})
            raw_confidence = getattr(intent_result, "confidence", None)
            secondary_intents = getattr(intent_result, "secondary_intents", [])
        elif isinstance(intent_result, dict):
            normalized_intent = str(intent_result.get("intent") or "UNKNOWN").strip().upper()
            entities = intent_result.get("entities", {})
            raw_confidence = intent_result.get("confidence")
            secondary_intents = intent_result.get("secondary_intents", [])
        else:
            normalized_intent = str(intent_result or "UNKNOWN").strip().upper()
            entities = {}
            raw_confidence = None
            secondary_intents = []
        if not isinstance(entities, dict):
            entities = {}
        if not isinstance(secondary_intents, list):
            secondary_intents = []

        confidence = normalize_confidence(raw_confidence)
        normalized_secondary = list(
            dict.fromkeys(
                str(intent).strip().upper()
                for intent in secondary_intents
                if isinstance(intent, str)
                and intent.strip()
                and str(intent).strip().upper() != normalized_intent
            )
        )
        plan = {
            "intent": normalized_intent,
            "primary_intent": normalized_intent,
            "confidence": confidence if confidence is not None else 0.0,
            "entities": entities,
            "secondary_intents": normalized_secondary,
            "requires_clarification": False,
            "clarification_message": "",
            "deferred_clarifications": [],
            "actions": [],
            "template_intents": [],
            "reasoning_summary": "",
            "action": "llm_fallback",
            "tool_args": {},
            "response_mode": "conversation",
        }

        def finish():
            self._append_secondary_intents(
                plan,
                normalized_secondary,
                message,
                entities,
                customer_id,
                context,
            )
            if plan["actions"] and plan["requires_clarification"]:
                clarification = plan.get("clarification_message")
                if isinstance(clarification, str) and clarification.strip():
                    plan["deferred_clarifications"].append(clarification.strip())
                plan["requires_clarification"] = False
                plan["clarification_message"] = ""
            return self._finalize_plan(plan)

        if (
            isinstance(context, dict)
            and context.get("follow_up_candidate") is True
            and context.get("has_assistant_context") is not True
            and normalized_intent not in ORDER_INTENTS
        ):
            plan["response_mode"] = "clarification"
            self._require_clarification(
                plan,
                "Mình chưa thấy lựa chọn hoặc sản phẩm được nhắc tới trong ngữ cảnh "
                "hiện tại. Bạn gửi tên sản phẩm hoặc nhắc lại lựa chọn giúp mình nhé.",
            )
            return finish()

        if normalized_intent in CONVERSATIONAL_INTENTS:
            plan["reasoning_summary"] = "Dùng luồng hội thoại hiện có; không cần tool."
            return finish()

        if normalized_intent == "UNKNOWN":
            plan["response_mode"] = "clarification"
            self._require_clarification(
                plan,
                "Mình chưa rõ nhu cầu của bạn. Bạn muốn tìm sản phẩm, hỏi cách chăm sóc "
                "da, thông tin đơn hàng hay chính sách của HOOGI ạ?",
            )
            return finish()

        if normalized_intent in ORDER_INTENTS:
            if normalized_intent in AUTH_REQUIRED_ORDER_INTENTS and (
                customer_id is None or not str(customer_id).strip()
            ):
                plan["response_mode"] = "require_auth"
                self._require_clarification(
                    plan,
                    "Bạn cần đăng nhập để tra cứu hoặc quản lý đơn hàng.",
                )
                return finish()

            if normalized_intent in {"ORDER.RETURN", "ORDER_RETURN"}:
                plan["response_mode"] = "return_policy"
                plan["reasoning_summary"] = "Dùng policy response hiện có; không ghi dữ liệu."
            elif normalized_intent in {"ORDER.CANCEL", "ORDER_CANCEL"}:
                order_id = self._validated_order_id(entities.get("order_id"))
                order_id = order_id or self._extract_order_id(message)
                if order_id:
                    plan["response_mode"] = "cancel_policy"
                    plan["tool_args"] = {"order_id": str(order_id)}
                    plan["reasoning_summary"] = "Chỉ cung cấp hướng dẫn CSKH; không hủy đơn."
                else:
                    plan["response_mode"] = "cancel_policy"
                    self._require_clarification(
                        plan,
                        "Bạn vui lòng cung cấp Mã đơn hàng cần hủy để shop hỗ trợ nhé."
                    )
            else:
                if not confidence_allows_actions(confidence):
                    plan["response_mode"] = "order_tracking"
                    self._require_clarification(
                        plan,
                        "Mình chưa đủ chắc chắn về yêu cầu tra cứu. Bạn xác nhận lại giúp mình nhé.",
                    )
                    return finish()
                order_id = self._validated_order_id(entities.get("order_id"))
                order_id = order_id or self._extract_order_id(message)
                if order_id and re.fullmatch(r"[1-9][0-9]*", str(order_id)):
                    plan["actions"].append(
                        self._make_action(
                            "get_order",
                            normalized_intent,
                            {"order_id": str(order_id)},
                            required=True,
                            action_id="action-1",
                        )
                    )
                    plan["response_mode"] = "order_tracking"
                    plan["reasoning_summary"] = "Tra cứu mã đơn qua tool có ownership check."
                else:
                    plan["response_mode"] = "order_tracking"
                    self._require_clarification(
                        plan,
                        "Bạn vui lòng cung cấp Mã đơn hàng để shop kiểm tra nhé."
                    )
            return finish()

        if normalized_intent in {"PRODUCT.DETAIL", "PRODUCT_DETAIL"}:
            plan["response_mode"] = "product_detail"
            if not confidence_allows_actions(confidence):
                self._require_clarification(
                    plan,
                    "Mình chưa đủ chắc chắn về yêu cầu. Bạn mô tả lại sản phẩm cần xem "
                    "chi tiết giúp mình nhé.",
                )
                return finish()

            brands = _entity_values(entities.get("brand"))
            if len(brands) > 1:
                self._require_clarification(
                    plan,
                    "Mình chưa xác định được thương hiệu cần tìm. Bạn cho mình biết "
                    "tên sản phẩm hoặc một thương hiệu cụ thể nhé.",
                )
                return finish()

            query = _product_detail_query(message, entities)
            lookup_type = _product_lookup_type(message, query)
            if (
                isinstance(context, dict)
                and context.get("follow_up_candidate") is True
                and (not query or query.isdigit())
            ):
                self._require_clarification(
                    plan,
                    "Mình chưa có danh sách lựa chọn được lưu an toàn để hiểu "
                    "“loại thứ mấy”. Bạn gửi lại tên sản phẩm, thương hiệu hoặc "
                    "dung tích cụ thể giúp mình nhé.",
                )
                return finish()
            if not query:
                self._require_clarification(
                    plan,
                    "Bạn cho mình biết tên sản phẩm muốn xem chi tiết nhé.",
                )
                return finish()

            arguments = {"query": query, "lookup_type": lookup_type}
            if brands:
                arguments["brand"] = brands[0]
            plan["actions"].append(
                self._make_action(
                    "get_product_detail",
                    normalized_intent,
                    arguments,
                    required=True,
                    action_id="action-1",
                )
            )
            plan["reasoning_summary"] = (
                "Tìm kiếm sản phẩm theo tên hoặc mã đã xác minh từ backend."
            )
            return finish()

        if normalized_intent in SKINCARE_INTENTS:
            if not confidence_allows_actions(confidence):
                plan["response_mode"] = "skincare_knowledge"
                self._require_clarification(
                    plan,
                    "Bạn muốn hỏi về loại da, vấn đề da, thành phần hay quy trình "
                    "chăm sóc nào? Mô tả thêm giúp mình nhé.",
                )
                return finish()
            query = str(message or "").strip()
            if not query:
                plan["response_mode"] = "skincare_knowledge"
                self._require_clarification(
                    plan,
                    "Bạn mô tả thêm câu hỏi chăm sóc da để mình tra cứu tài liệu nhé.",
                )
                return finish()
            plan["actions"].append(
                self._make_action(
                    "search_skincare_knowledge",
                    normalized_intent,
                    {"query": query[:1000]},
                    required=True,
                    action_id="action-1",
                )
            )
            plan["response_mode"] = "skincare_knowledge"
            plan["reasoning_summary"] = (
                "Tra cứu kho kiến thức skincare đã rà nguồn; không dùng catalog."
            )
            return finish()

        if normalized_intent in FAQ_INTENTS:
            if not confidence_allows_actions(confidence):
                plan["response_mode"] = "clarification"
                self._require_clarification(
                    plan,
                    "Mình chưa xác định chắc bạn đang hỏi về giao hàng, thanh toán "
                    "hay chính sách nào. Bạn nói rõ hơn giúp mình nhé.",
                )
                return finish()
            plan["response_mode"] = "faq_template"
            plan["template_key"] = normalized_intent
            plan["reasoning_summary"] = (
                "FAQ chỉ được trả lời bằng template đã lưu cho intent và ngôn ngữ."
            )
            return finish()

        primary_action_type = INTENT_ACTIONS.get(normalized_intent)
        if primary_action_type in {
            "search_products",
            "recommend_products",
            "search_services",
        }:
            if not confidence_allows_actions(confidence):
                plan["response_mode"] = (
                    "recommendation"
                    if primary_action_type == "recommend_products"
                    else "catalog"
                    if primary_action_type == "search_products"
                    else "service"
                )
                self._require_clarification(
                    plan,
                    "Mình chưa đủ chắc chắn về nhu cầu để tìm dữ liệu chính xác. Bạn mô tả lại giúp mình nhé.",
                )
                return finish()

            if primary_action_type == "recommend_products":
                arguments, clarification = self._recommendation_arguments(
                    message,
                    entities,
                )
                if clarification:
                    plan["response_mode"] = "recommendation"
                    self._require_clarification(plan, clarification)
                    return finish()
            else:
                arguments = self._search_arguments(message, entities)

            if not arguments["query"]:
                plan["response_mode"] = (
                    "catalog" if primary_action_type == "search_products" else "service"
                )
                self._require_clarification(
                    plan,
                    "Bạn cho mình biết rõ hơn sản phẩm hoặc dịch vụ muốn tìm nhé.",
                )
                return finish()

            plan["actions"].append(
                self._make_action(
                    primary_action_type,
                    normalized_intent,
                    arguments,
                    required=True,
                    action_id="action-1",
                )
            )
            plan["response_mode"] = {
                "search_products": "catalog",
                "recommend_products": "recommendation",
                "search_services": "service",
            }[primary_action_type]
            plan["reasoning_summary"] = (
                "Intent đã xác nhận được ánh xạ sang action đọc dữ liệu trong allowlist."
            )
            return finish()

        plan["reasoning_summary"] = "Không có action đọc dữ liệu được hỗ trợ cho intent này."
        return finish()

    def _append_secondary_intents(
        self,
        plan: dict,
        secondary_intents: list[str],
        message: str,
        entities: dict,
        customer_id: Optional[str],
        context: Optional[Dict[str, Any]],
    ) -> None:
        if (
            plan["confidence"] < 0.5
            or plan["response_mode"] == "require_auth"
            or plan["primary_intent"] == "UNKNOWN"
            or (
                isinstance(context, dict)
                and context.get("follow_up_candidate") is True
            )
        ):
            return

        for secondary_intent in secondary_intents:
            if secondary_intent in FAQ_INTENTS:
                if (
                    secondary_intent != plan["primary_intent"]
                    and secondary_intent not in plan["template_intents"]
                ):
                    plan["template_intents"].append(secondary_intent)
                continue

            action_type = INTENT_ACTIONS.get(secondary_intent)
            if action_type is None or len(plan["actions"]) >= MAX_ACTIONS_PER_REQUEST:
                continue
            if (
                plan["primary_intent"] in {"PRODUCT.RECOMMEND", "PRODUCT_RECOMMEND"}
                and action_type == "search_products"
            ):
                continue

            if any(
                action.get("source_intent") == secondary_intent
                for action in plan["actions"]
                if isinstance(action, dict)
            ):
                continue

            if action_type == "recommend_products":
                arguments, clarification = self._recommendation_arguments(
                    message,
                    entities,
                )
                if clarification:
                    plan["deferred_clarifications"].append(clarification)
                    continue
            elif action_type in {"search_products", "search_services"}:
                arguments = self._search_arguments(message, entities)
                if not arguments["query"]:
                    plan["deferred_clarifications"].append(
                        "Bạn cho mình biết rõ hơn sản phẩm hoặc dịch vụ muốn tìm nhé."
                    )
                    continue
            elif action_type == "get_product_detail":
                brands = _entity_values(entities.get("brand"))
                if len(brands) > 1:
                    plan["deferred_clarifications"].append(
                        "Bạn cho mình biết một thương hiệu cụ thể hoặc tên sản phẩm cần xem nhé."
                    )
                    continue
                query = _product_detail_query(message, entities)
                if not query:
                    plan["deferred_clarifications"].append(
                        "Bạn cho mình biết tên sản phẩm, SKU hoặc barcode cần xem chi tiết nhé."
                    )
                    continue
                arguments = {
                    "query": query,
                    "lookup_type": _product_lookup_type(message, query),
                }
                if brands:
                    arguments["brand"] = brands[0]
            elif action_type == "get_order":
                if customer_id is None or not str(customer_id).strip():
                    plan["deferred_clarifications"].append(
                        "Bạn cần đăng nhập để tra cứu đơn hàng."
                    )
                    continue
                order_id = self._validated_order_id(entities.get("order_id"))
                order_id = order_id or self._extract_order_id(message)
                if not order_id or not re.fullmatch(r"[1-9][0-9]*", str(order_id)):
                    plan["deferred_clarifications"].append(
                        "Bạn vui lòng cung cấp mã đơn hàng để mình kiểm tra."
                    )
                    continue
                arguments = {"order_id": str(order_id)}
            elif action_type == "search_skincare_knowledge":
                query = str(message or "").strip()
                if not query:
                    plan["deferred_clarifications"].append(
                        "Bạn mô tả thêm câu hỏi chăm sóc da để mình tra cứu tài liệu nhé."
                    )
                    continue
                arguments = {"query": query[:1000]}
            else:
                continue

            tool_name = ACTION_TYPES[action_type]["tool_name"]
            if any(
                action.get("tool_name") == tool_name
                and action.get("arguments") == arguments
                for action in plan["actions"]
                if isinstance(action, dict)
            ):
                continue

            plan["actions"].append(
                self._make_action(
                    action_type,
                    secondary_intent,
                    arguments,
                    required=False,
                    action_id=f"action-{len(plan['actions']) + 1}",
                )
            )

    @staticmethod
    def _search_arguments(message: str, entities: dict) -> dict:
        return {
            "query": str(message or "").strip(),
            "entities": dict(entities),
        }

    @staticmethod
    def _recommendation_arguments(message: str, entities: dict) -> tuple[dict, str | None]:
        query = str(message or "").strip()
        if not query or len(query) > 1000:
            return {}, "Bạn mô tả ngắn gọn sản phẩm hoặc nhu cầu muốn được gợi ý nhé."

        def values_for(field: str) -> list[str] | None:
            value = entities.get(field)
            if value is None:
                return []
            if isinstance(value, str) and value.strip():
                return [value.strip()]
            if (
                isinstance(value, list)
                and value
                and all(isinstance(item, str) and item.strip() for item in value)
            ):
                return list(dict.fromkeys(item.strip() for item in value))
            return None

        category_values = values_for("product_category")
        brand_values = values_for("brand")
        skin_type_values = values_for("skin_type")
        if any(value is None for value in (category_values, brand_values, skin_type_values)):
            return {}, "Mình chưa xác định được chính xác tiêu chí sản phẩm. Bạn nói rõ hơn giúp mình nhé."
        if any(len(value) > 1 for value in (category_values, brand_values, skin_type_values)):
            return {}, "Bạn chọn giúp mình một danh mục, thương hiệu và loại da để lọc chính xác nhé."
        if entities.get("budget_parse_error"):
            return (
                {},
                "Bạn cho mình biết ngân sách bằng đồng hoặc nghìn đồng, và mức đó là tối đa, tối thiểu hay khoảng giá nhé.",
            )

        budget_mentioned = bool(
            re.search(
                r"\b(?:gia|price|budget|ngan sach|under|below|above|at most|at least|"
                r"duoi|toi da|nho hon|tren|it nhat|tu|min|minimum|max|usd|eur|dollar)\b|[$€£]",
                _fold_product_text(query),
            )
            and re.search(r"\d", query)
        )
        min_price = entities.get("budget_min")
        max_price = entities.get("budget_max")
        if budget_mentioned and min_price is None and max_price is None:
            return (
                {},
                "Bạn xác nhận giúp ngân sách theo đồng hoặc nghìn đồng và mức giá mong muốn nhé.",
            )
        for price in (min_price, max_price):
            if price is not None and (
                isinstance(price, bool)
                or not isinstance(price, (int, float))
                or not math.isfinite(float(price))
                or price < 0
            ):
                return {}, "Mức giá chưa hợp lệ. Bạn nhập lại ngân sách bằng đồng hoặc nghìn đồng nhé."
        if min_price is not None and max_price is not None and min_price > max_price:
            return {}, "Mức giá tối thiểu không thể lớn hơn mức giá tối đa. Bạn kiểm tra lại nhé."

        other_constraints = []
        for field in ("ingredient", "skin_concern", "product_function"):
            values = values_for(field)
            if values is None:
                return {}, "Mình chưa xác định được một số yêu cầu ngoài bộ lọc hiện hỗ trợ."
            if values:
                other_constraints.append({"type": field, "values": values})

        product_category = category_values[0] if category_values else None
        brand = brand_values[0] if brand_values else None
        skin_type = skin_type_values[0] if skin_type_values else None
        if not any(
            value is not None
            for value in (product_category, brand, skin_type, min_price, max_price)
        ):
            return (
                {},
                "Bạn muốn được gợi ý loại sản phẩm nào, hoặc có loại da, thương hiệu hay ngân sách cụ thể không ạ?",
            )

        return (
            {
                "query": query,
                "skin_type": skin_type,
                "product_category": product_category,
                "brand": brand,
                "min_price": min_price,
                "max_price": max_price,
                "other_constraints": other_constraints,
            },
            None,
        )

    @staticmethod
    def _make_action(
        action_type: str,
        source_intent: str,
        arguments: dict,
        required: bool,
        action_id: str,
    ) -> dict:
        return {
            "action_id": action_id,
            "action_type": action_type,
            "source_intent": source_intent,
            "tool_name": ACTION_TYPES[action_type]["tool_name"],
            "arguments": arguments,
            "required": required,
            "status": "pending",
        }

    @staticmethod
    def _require_clarification(plan: dict, message: str) -> None:
        plan["requires_clarification"] = True
        plan["clarification_message"] = message
        plan["reasoning_summary"] = "Thiếu thông tin hoặc độ tin cậy để thực thi an toàn."

    @staticmethod
    def _finalize_plan(plan: dict) -> dict:
        if plan["actions"]:
            first_action = plan["actions"][0]
            plan["action"] = first_action["action_type"]
            plan["tool_args"] = dict(first_action["arguments"])
        elif plan["response_mode"] == "require_auth":
            plan["action"] = "require_auth"
            plan["tool_args"] = {}
        elif plan["response_mode"] in {
            "cancel_policy",
            "return_policy",
            "faq_template",
            "unsupported_knowledge",
        }:
            plan["action"] = "reply_template"
            if plan["response_mode"] == "faq_template":
                plan["tool_args"] = {
                    "intent_key": plan.get("template_key"),
                }
            elif not isinstance(plan.get("tool_args"), dict):
                plan["tool_args"] = {}
        else:
            plan["action"] = "llm_fallback"
            plan["tool_args"] = {}
        return plan

    @staticmethod
    def _extract_order_id(message: str) -> str | None:
        message = message or ""
        contextual_match = re.search(
            r"\b(?:"
            r"mã\s*(?:(?:đơn(?:\s*hàng)?|order)\s*)?"
            r"|(?:đơn(?:\s*hàng)?|order)\s*mã\s*"
            r"|order\s*(?:id|no|number)\s*"
            r")"
            r"\s*(?:(?:là|số|[:#-])\s*)*([A-Za-z0-9-]+)",
            message,
            flags=re.IGNORECASE,
        )
        if contextual_match:
            candidate = contextual_match.group(1).lstrip("#")
            if Orchestrator._is_order_id(candidate, allow_short_numeric=True):
                return candidate

        for token in re.findall(r"(?<!\w)#?[A-Za-z0-9-]+", message):
            candidate = token.lstrip("#")
            if Orchestrator._is_order_id(candidate):
                return candidate
        return None

    @staticmethod
    def _is_order_id(candidate: str, allow_short_numeric: bool = False) -> bool:
        candidate = candidate.strip()
        if candidate.lower() in {"shop", "HOOGI", "admin", "là", "số", "của"}:
            return False
        if not re.fullmatch(r"[A-Za-z0-9-]+", candidate):
            return False
        if candidate.isdigit():
            return len(candidate) >= (1 if allow_short_numeric else 4)
        return (
            len(candidate) >= 4
            and any(char.isdigit() for char in candidate)
            and any(char.isalpha() for char in candidate)
        )

    @staticmethod
    def _validated_order_id(value: Any) -> Optional[str]:
        if value is None:
            return None
        candidate = str(value).strip()
        return (
            candidate
            if Orchestrator._is_order_id(candidate, allow_short_numeric=True)
            else None
        )
