import asyncio
import unittest
from unittest.mock import patch

import requests

from agents import executor as executor_module
from agents.action_plan import ACTION_TYPES
from agents.input_processor import InputProcessor
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator
from tools import backend_client as backend_client_module


class StubResponse:
    def __init__(self, status_code=200, payload=None, json_error=None):
        self.status_code = status_code
        self.payload = payload
        self.json_error = json_error

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(
                f"HTTP {self.status_code}",
                response=self,
            )

    def json(self):
        if self.json_error:
            raise self.json_error
        return self.payload


def _product(
    product_id,
    name,
    alias,
    brand="",
    sku=None,
    barcode=None,
    size=None,
):
    return {
        "product_id": product_id,
        "name": name,
        "alias": alias,
        "brandname": brand,
        "sku": sku,
        "barcode": barcode,
        "size": size,
        "price": 200000,
        "pricesale": 150000,
    }


def _search_payload(items, total=None):
    return {
        "success": True,
        "data": items,
        "total": len(items) if total is None else total,
    }


class G42ProductDetailTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = Orchestrator()

    @staticmethod
    def _detail_response(product_id=1, **fields):
        product = {"product_id": product_id, "name": "Serum X", **fields}
        return {
            "success": True,
            "data": {
                "product": product,
                "relatedProducts": [],
                "clinicServices": [],
            },
        }

    @staticmethod
    def _action(query="Cicaplast B5", lookup_type="name", brand=None):
        arguments = {"query": query, "lookup_type": lookup_type}
        if brand:
            arguments["brand"] = brand
        return {
            "action_id": "action-1",
            "action_type": "get_product_detail",
            "source_intent": "PRODUCT.DETAIL",
            "tool_name": "get_product_detail",
            "arguments": arguments,
            "required": True,
            "status": "pending",
        }

    def _plan(self, query="Cicaplast B5", lookup_type="name", brand=None):
        action = self._action(query, lookup_type, brand)
        return {
            "intent": "PRODUCT.DETAIL",
            "primary_intent": "PRODUCT.DETAIL",
            "confidence": 0.9,
            "secondary_intents": [],
            "actions": [action],
            "action": "get_product_detail",
            "tool_args": action["arguments"],
            "response_mode": "product_detail",
            "requires_clarification": False,
        }

    def test_orchestrator_extracts_natural_name_and_brand_queries(self):
        examples = (
            (
                "Cho tôi xem chi tiết kem chống nắng Skin Aqua.",
                {"product_category": "kem chống nắng"},
                "Skin Aqua",
                None,
            ),
            (
                "Cho toi xem chi tiet kem chong nang Skin Aqua.",
                {"product_category": "kem chống nắng"},
                "Skin Aqua",
                None,
            ),
            (
                "Serum Niacinamide của The Ordinary có gì?",
                {"product_category": "serum", "brand": "the ordinary"},
                "Niacinamide",
                "the ordinary",
            ),
            (
                "Thông tin sản phẩm Cicaplast B5",
                {},
                "Cicaplast B5",
                None,
            ),
        )
        for message, entities, expected_query, expected_brand in examples:
            with self.subTest(message=message):
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.DETAIL",
                        "confidence": 0.9,
                        "entities": entities,
                    },
                    message,
                )
                action = plan["actions"][0]
                self.assertEqual(action["action_type"], "get_product_detail")
                self.assertEqual(action["arguments"]["query"], expected_query)
                self.assertEqual(action["arguments"].get("brand"), expected_brand)
        self.assertIn("get_product_detail", ACTION_TYPES)

    def test_identifier_labels_are_not_trusted_as_detail_identifiers(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.DETAIL",
                "confidence": 0.9,
                "entities": {},
            },
            "xem chi tiết sản phẩm có alias ABC-123",
        )
        self.assertEqual(plan["actions"][0]["arguments"]["query"], "ABC-123")
        self.assertNotIn("identifier", plan["actions"][0]["arguments"])

    def test_unresolved_product_pronoun_does_not_search_ingredient_as_product_name(self):
        examples = (
            (
                "Sản phẩm này có chứa niacinamide không?",
                {"ingredient": "niacinamide"},
            ),
            ("Sản phẩm này giá bao nhiêu?", {}),
        )
        for message, entities in examples:
            with self.subTest(message=message):
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.DETAIL",
                        "confidence": 0.9,
                        "entities": entities,
                    },
                    message,
                )
                self.assertTrue(plan["requires_clarification"])
                self.assertEqual(plan["actions"], [])

    def test_orchestrator_marks_explicit_sku_and_barcode_queries(self):
        for message, lookup_type, query in (
            ("SKU: SK-12345", "sku", "SK-12345"),
            ("Mã vạch: 8931234567890", "barcode", "8931234567890"),
            ("8931234567890", "code", "8931234567890"),
        ):
            with self.subTest(message=message):
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.DETAIL",
                        "confidence": 0.9,
                        "entities": {},
                    },
                    message,
                )
                self.assertEqual(
                    plan["actions"][0]["arguments"]["lookup_type"],
                    lookup_type,
                )
                self.assertEqual(
                    plan["actions"][0]["arguments"]["query"],
                    query,
                )

    def test_ordinal_follow_up_requires_restatement_without_saved_candidates(self):
        for message in (
            "loại thứ nhất",
            "loại thứ hai",
            "loại thứ 2",
            "loại thứ ba",
            "loại thứ chín",
            "loại thứ 9",
        ):
            with self.subTest(message=message):
                processed = InputProcessor().process(
                    "g42-option-followup",
                    message,
                    history=[
                        {"role": "assistant", "content": "Mình tìm thấy vài sản phẩm."}
                    ],
                )
                self.assertTrue(processed.context["follow_up_candidate"])
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.DETAIL",
                        "confidence": 0.9,
                        "entities": {},
                    },
                    processed.message,
                    context=processed.context,
                )
                self.assertTrue(plan["requires_clarification"])
                self.assertEqual(plan["actions"], [])

    def test_exact_name_restatement_is_searched_again(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.DETAIL",
                "confidence": 0.9,
                "entities": {},
            },
            "loại thứ hai là Cicaplast B5",
            context={
                "has_assistant_context": True,
                "follow_up_candidate": True,
            },
        )
        self.assertFalse(plan["requires_clarification"])
        self.assertEqual(plan["actions"][0]["arguments"]["query"], "Cicaplast B5")

    def test_backend_name_search_uses_existing_query_and_paginates(self):
        first = _product(1, "Cicaplast B5 Baume", "cicaplast-b5")
        second = _product(2, "Cicaplast B5 Gel", "cicaplast-b5-gel")
        responses = [
            StubResponse(payload=_search_payload([first], total=2)),
            StubResponse(payload=_search_payload([second], total=2)),
        ]
        with patch.object(
            backend_client_module,
            "PRODUCT_DETAIL_SEARCH_PAGE_SIZE",
            1,
        ), patch.object(
            backend_client_module,
            "_request_with_retry",
            side_effect=responses,
        ) as request:
            results = backend_client_module.search_products_for_detail(
                "Cicaplast B5"
            )

        self.assertEqual([result["product_id"] for result in results], ["1", "2"])
        self.assertEqual(request.call_count, 2)
        self.assertEqual(request.call_args_list[0].kwargs["params"]["q"], "Cicaplast B5")
        self.assertEqual(request.call_args_list[1].kwargs["params"]["page"], 2)

    def test_backend_search_falls_back_to_accent_insensitive_catalog_match(self):
        product = _product(
            3,
            "Nước tẩy trang Bioderma",
            "nuoc-tay-trang-bioderma",
            brand="Bioderma",
        )
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            side_effect=[
                StubResponse(payload=_search_payload([], total=0)),
                StubResponse(payload=_search_payload([product])),
            ],
        ) as request:
            results = backend_client_module.search_products_for_detail(
                "nuoc tay trang bioderma"
            )
        self.assertEqual([result["product_id"] for result in results], ["3"])
        self.assertEqual(request.call_args_list[0].kwargs["params"]["q"], "nuoc tay trang bioderma")
        self.assertNotIn("q", request.call_args_list[1].kwargs["params"])

    def test_backend_search_accepts_backend_substring_matches_not_unverified_fuzzy(self):
        product = _product(4, "Cicaplast B5 Baume", "cicaplast-b5")
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload=_search_payload([product])),
        ):
            results = backend_client_module.search_products_for_detail("Cicaplast B")
        self.assertEqual([result["product_id"] for result in results], ["4"])

    def test_sku_and_barcode_are_matched_exactly_against_backend_rows(self):
        products = [
            _product(5, "Serum A", "serum-a", sku="SK-100", barcode="8930000000001"),
            _product(6, "Serum B", "serum-b", sku="SK-200", barcode="8930000000002"),
        ]
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload=_search_payload(products)),
        ) as request:
            sku_results = backend_client_module.search_products_for_detail(
                "SK-200", lookup_type="sku"
            )
        self.assertEqual([item["product_id"] for item in sku_results], ["6"])
        self.assertNotIn("q", request.call_args.kwargs["params"])

        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload=_search_payload(products)),
        ):
            barcode_results = backend_client_module.search_products_for_detail(
                "8930000000001", lookup_type="barcode"
            )
        self.assertEqual([item["product_id"] for item in barcode_results], ["5"])

    def test_unknown_numeric_text_is_not_accepted_as_barcode_without_backend_match(self):
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            side_effect=[
                StubResponse(payload=_search_payload([])),
                StubResponse(payload=_search_payload([])),
            ],
        ):
            results = backend_client_module.search_products_for_detail(
                "1234567890123", lookup_type="code"
            )
        self.assertEqual(results, [])

    def test_backend_client_rejects_invalid_search_json_and_shape(self):
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(json_error=ValueError("not JSON")),
        ):
            with self.assertRaises(backend_client_module.InvalidBackendResponseError):
                backend_client_module.search_products_for_detail("Cicaplast")

    def test_backend_client_calls_detail_with_backend_identifier_and_handles_404_json(self):
        payload = self._detail_response(product_id=13, alias="serum-13")
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload=payload),
        ) as request:
            result = backend_client_module.get_product_detail("serum-13")
        self.assertEqual(result, payload)
        self.assertIn(
            "/api/product-detail/serum-13",
            request.call_args.args[0],
        )

        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(status_code=404),
        ):
            self.assertIsNone(
                backend_client_module.get_product_detail("missing-product")
            )

        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(json_error=ValueError("not JSON")),
        ):
            with self.assertRaises(backend_client_module.InvalidBackendResponseError):
                backend_client_module.get_product_detail("serum-13")

        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload={"success": True, "data": []}),
        ):
            with self.assertRaises(backend_client_module.InvalidBackendResponseError):
                backend_client_module.search_products_for_detail("Cicaplast")

    def test_search_http_timeout_and_too_many_results_are_explicit(self):
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            side_effect=requests.Timeout("timeout"),
        ):
            with self.assertRaises(requests.Timeout):
                backend_client_module.search_products_for_detail("Cicaplast")

        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(status_code=500),
        ):
            with self.assertRaises(requests.HTTPError):
                backend_client_module.search_products_for_detail("Cicaplast")

        with patch.object(
            backend_client_module,
            "PRODUCT_DETAIL_SEARCH_MAX_ITEMS",
            1,
        ), patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=StubResponse(payload=_search_payload([], total=2)),
        ):
            with self.assertRaises(backend_client_module.ProductSearchTooBroadError):
                backend_client_module.search_products_for_detail("Cicaplast")

    def test_executor_resolves_one_backend_candidate_then_gets_detail(self):
        candidate = _product(7, "Cicaplast B5", "cicaplast-b5")
        detail = self._detail_response(
            product_id=7,
            alias="cicaplast-b5",
            brandname="La Roche-Posay",
            size="40",
            unit="ml",
        )
        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[candidate],
        ) as search, patch.object(
            executor_module,
            "get_product_detail",
            return_value=detail,
        ) as get_detail:
            result = executor_module.Executor().execute(self._plan())

        search.assert_called_once_with("Cicaplast B5", lookup_type="name", brand=None)
        get_detail.assert_called_once_with("cicaplast-b5")
        self.assertEqual(result["status"], "success")
        self.assertEqual(
            result["actions"][0]["data"]["product"],
            {
                "name": "Serum X",
                "brandname": "La Roche-Posay",
                "size": "40",
                "unit": "ml",
            },
        )

    def test_executor_passes_verified_sku_and_barcode_lookup_modes(self):
        candidate = _product(17, "Serum A", "serum-a")
        for lookup_type, query in (
            ("sku", "SK-17"),
            ("barcode", "8930000000017"),
        ):
            with self.subTest(lookup_type=lookup_type):
                with patch.object(
                    executor_module,
                    "search_products_for_detail",
                    return_value=[candidate],
                ) as search, patch.object(
                    executor_module,
                    "get_product_detail",
                    return_value=self._detail_response(
                        product_id=17,
                        alias="serum-a",
                    ),
                ):
                    result = executor_module.Executor().execute(
                        self._plan(query, lookup_type)
                    )
                search.assert_called_once_with(
                    query,
                    lookup_type=lookup_type,
                    brand=None,
                )
                self.assertEqual(result["status"], "success")

    def test_executor_does_not_call_detail_for_ambiguous_or_missing_results(self):
        candidates = [
            _product(8, "Cicaplast B5 Baume", "cicaplast-b5"),
            _product(9, "Cicaplast B5 Gel", "cicaplast-b5-gel"),
        ]
        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=candidates,
        ), patch.object(executor_module, "get_product_detail") as get_detail:
            result = executor_module.Executor().execute(self._plan())
        get_detail.assert_not_called()
        self.assertEqual(result["actions"][0]["error_code"], "AMBIGUOUS_PRODUCT")
        self.assertEqual(result["actions"][0]["data"]["candidate_count"], 2)

        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[],
        ), patch.object(executor_module, "get_product_detail") as get_detail:
            missing = executor_module.Executor().execute(self._plan())
        get_detail.assert_not_called()
        self.assertEqual(missing["actions"][0]["error_code"], "NOT_FOUND")

    def test_executor_handles_backend_errors_and_mismatched_detail(self):
        failures = (
            (requests.Timeout("timeout"), "BACKEND_UNAVAILABLE"),
            (
                requests.HTTPError("server error", response=StubResponse(status_code=500)),
                "BACKEND_REJECTED",
            ),
            (
                backend_client_module.InvalidBackendResponseError("invalid JSON"),
                "INVALID_BACKEND_RESPONSE",
            ),
            (
                backend_client_module.ProductSearchTooBroadError("too many"),
                "TOO_MANY_MATCHES",
            ),
        )
        for error, code in failures:
            with self.subTest(code=code):
                with patch.object(
                    executor_module,
                    "search_products_for_detail",
                    side_effect=error,
                ):
                    result = executor_module.Executor().execute(self._plan())
                self.assertEqual(result["actions"][0]["error_code"], code)

        candidate = _product(10, "Cicaplast B5", "cicaplast-b5")
        detail_failures = (
            (requests.Timeout("detail timeout"), "BACKEND_UNAVAILABLE"),
            (
                requests.HTTPError(
                    "detail error",
                    response=StubResponse(status_code=500),
                ),
                "BACKEND_REJECTED",
            ),
            (
                backend_client_module.InvalidBackendResponseError("invalid detail JSON"),
                "INVALID_BACKEND_RESPONSE",
            ),
        )
        for error, code in detail_failures:
            with self.subTest(detail_error=code):
                with patch.object(
                    executor_module,
                    "search_products_for_detail",
                    return_value=[candidate],
                ), patch.object(
                    executor_module,
                    "get_product_detail",
                    side_effect=error,
                ):
                    result = executor_module.Executor().execute(self._plan())
                self.assertEqual(result["actions"][0]["error_code"], code)

        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[candidate],
        ), patch.object(
            executor_module,
            "get_product_detail",
            return_value=self._detail_response(product_id=11, alias="other-alias"),
        ):
            mismatch = executor_module.Executor().execute(self._plan())
        self.assertEqual(
            mismatch["actions"][0]["error_code"],
            "INVALID_BACKEND_RESPONSE",
        )

    def test_executor_rejects_incomplete_search_and_detail_responses(self):
        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[{"name": "Cicaplast B5"}],
        ), patch.object(executor_module, "get_product_detail") as get_detail:
            incomplete_candidate = executor_module.Executor().execute(self._plan())
        get_detail.assert_not_called()
        self.assertEqual(
            incomplete_candidate["actions"][0]["error_code"],
            "INVALID_BACKEND_RESPONSE",
        )

        candidate = _product(12, "Cicaplast B5", "cicaplast-b5")
        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[candidate],
        ), patch.object(
            executor_module,
            "get_product_detail",
            return_value={"success": True, "data": {"product": {"name": "Serum X"}}},
        ):
            incomplete_detail = executor_module.Executor().execute(self._plan())
        self.assertEqual(
            incomplete_detail["actions"][0]["error_code"],
            "INVALID_BACKEND_RESPONSE",
        )

    def test_response_generator_formats_ambiguous_candidates_for_restatement(self):
        result = {
            "actions": [
                {
                    "action_type": "get_product_detail",
                    "success": False,
                    "error_code": "AMBIGUOUS_PRODUCT",
                    "data": {
                        "candidate_count": 2,
                        "candidates": [
                            {
                                "name": "Cicaplast B5 Baume",
                                "brandname": "La Roche-Posay",
                                "size": "40",
                                "unit": "ml",
                            },
                            {
                                "name": "Cicaplast B5 Gel",
                                "brandname": "La Roche-Posay",
                                "size": "15",
                                "unit": "ml",
                            },
                        ],
                    },
                }
            ]
        }
        reply, quick_replies = asyncio.run(
            ResponseGenerator().generate(
                "PRODUCT.DETAIL",
                {"response_mode": "product_detail"},
                result,
                "Cicaplast B5",
                [],
            )
        )
        self.assertIn("Cicaplast B5 Baume", reply)
        self.assertIn("40 ml", reply)
        self.assertIn("Cicaplast B5 Gel", reply)
        self.assertIn("thương hiệu hoặc dung tích", reply)
        self.assertEqual(quick_replies, ["Nhập tên sản phẩm", "Tìm sản phẩm"])

    def test_response_generator_formats_detail_without_llm_or_missing_values(self):
        result = {
            "actions": [
                {
                    "action_type": "get_product_detail",
                    "success": True,
                    "data": {
                        "product": {
                            "name": "Serum X",
                            "brandname": "Brand Y",
                            "pricesale": 150000,
                            "size": "30",
                            "unit": "ml",
                            "ingredients": "<p>Niacinamide</p>",
                            "reviews": [{"account_username": "private-user"}],
                        },
                        "relatedProducts": [],
                    },
                }
            ]
        }
        with patch("agents.response_generator.call_llm_with_fallback") as llm:
            reply, quick_replies = asyncio.run(
                ResponseGenerator().generate(
                    "PRODUCT.DETAIL",
                    {"response_mode": "product_detail"},
                    result,
                    "chi tiết sản phẩm",
                    [],
                )
            )
        llm.assert_not_called()
        self.assertIn("Serum X", reply)
        self.assertIn("150.000 VNĐ", reply)
        self.assertIn("Niacinamide", reply)
        self.assertNotIn("private-user", reply)
        self.assertEqual(quick_replies, ["Tìm sản phẩm khác", "Tư vấn thêm"])

    def test_response_generator_reports_not_found_for_product_not_order(self):
        result = {
            "actions": [
                {
                    "action_type": "get_product_detail",
                    "success": False,
                    "error_code": "NOT_FOUND",
                    "error_message": "Chưa tìm thấy sản phẩm phù hợp.",
                }
            ]
        }
        reply, quick_replies = asyncio.run(
            ResponseGenerator().generate(
                "PRODUCT.DETAIL",
                {"response_mode": "product_detail"},
                result,
                "chi tiết sản phẩm",
                [],
            )
        )
        self.assertIn("sản phẩm", reply)
        self.assertNotIn("đơn hàng", reply)
        self.assertEqual(quick_replies, ["Nhập tên sản phẩm", "Tìm sản phẩm"])


if __name__ == "__main__":
    unittest.main()
