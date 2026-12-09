import asyncio
import os
import unittest
from unittest.mock import patch

import requests

from agents import executor as executor_module
from agents.action_plan import ACTION_TYPES, INTENT_ACTIONS, MAX_ACTIONS_PER_REQUEST
from agents.executor import Executor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator
from tools import backend_client
from tools.backend_client import (
    InvalidBackendResponseError,
    RecommendationSearchTooBroadError,
    UnsupportedRecommendationFilterError,
)


class FakeResponse:
    def __init__(self, payload=None, status_code=200, invalid_json=False):
        self.payload = payload
        self.status_code = status_code
        self.invalid_json = invalid_json

    def raise_for_status(self):
        if self.status_code >= 400:
            response = requests.Response()
            response.status_code = self.status_code
            raise requests.HTTPError(response=response)

    def json(self):
        if self.invalid_json:
            raise ValueError("invalid json")
        return self.payload


def _product(
    product_id,
    name,
    brand="CeraVe",
    skin_type="Da dầu",
    price=250000,
    sale=None,
):
    return {
        "product_id": product_id,
        "name": name,
        "Brands": brand,
        "skintype": skin_type,
        "price": price,
        "pricesale": sale,
        "size": "50ml",
        "unit": "chai",
        "ingredients": "Niacinamide",
        "productfunction": "Cấp ẩm",
    }


def _filters_response():
    return FakeResponse(
        {
            "success": True,
            "data": {
                "categories": [
                    {
                        "category_id": 1,
                        "categoryname": "Serum",
                        "alias": "serum",
                    },
                    {
                        "category_id": 2,
                        "categoryname": "Kem dưỡng ẩm",
                        "alias": "kem-duong-am",
                    },
                ],
                "brands": [
                    {
                        "brand_id": 3,
                        "brandname": "CeraVe",
                        "alias": "cerave",
                    },
                    {
                        "brand_id": 4,
                        "brandname": "La Roche-Posay",
                        "alias": "la-roche-posay",
                    },
                ],
            },
        }
    )


def _skin_types_response(values=("Da dầu", "Da khô/Hỗn hợp khô")):
    return FakeResponse(
        {
            "success": True,
            "data": [{"skintype": value} for value in values],
        }
    )


def _products_response(products, total=None):
    return FakeResponse(
        {
            "success": True,
            "data": products,
            "total": len(products) if total is None else total,
        }
    )


class RecommendProductsV1Tests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = Orchestrator()

    def _plan(self, action_type="recommend_products", arguments=None):
        source_intent = (
            "PRODUCT.RECOMMEND"
            if action_type == "recommend_products"
            else "PRODUCT.SEARCH"
        )
        tool_name = ACTION_TYPES[action_type]["tool_name"]
        if arguments is None:
            arguments = {
                "query": "Gợi ý serum dưới 300 nghìn.",
                "skin_type": None,
                "product_category": "serum",
                "brand": None,
                "min_price": None,
                "max_price": 300000,
                "other_constraints": [],
            }
        action = {
            "action_id": "action-1",
            "action_type": action_type,
            "source_intent": source_intent,
            "tool_name": tool_name,
            "arguments": arguments,
            "required": True,
            "status": "pending",
        }
        return {
            "primary_intent": source_intent,
            "intent": source_intent,
            "confidence": 0.9,
            "secondary_intents": [],
            "requires_clarification": False,
            "actions": [action],
            "action": action_type,
            "tool_args": arguments,
            "response_mode": "recommendation",
        }

    @staticmethod
    def _request_responses(products, total=None, include_filters=True, include_skin=False):
        responses = []
        if include_filters:
            responses.append(_filters_response())
        if include_skin:
            responses.append(_skin_types_response())
        responses.append(_products_response(products, total))
        return responses

    def test_classifier_separates_recommendation_language_from_search(self):
        classifier = IntentClassifier()
        cases = [
            ("Da dầu, nên dùng kem dưỡng nào?", "PRODUCT.RECOMMEND"),
            ("Tôi có ngân sách 300 nghìn, gợi ý serum.", "PRODUCT.RECOMMEND"),
            ("Tư vấn sữa rửa mặt cho da khô.", "PRODUCT.RECOMMEND"),
            ("Gợi ý sản phẩm của La Roche-Posay dưới 500 nghìn.", "PRODUCT.RECOMMEND"),
            ("Tìm tất cả serum Niacinamide.", "PRODUCT.SEARCH"),
        ]
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            for message, expected in cases:
                with self.subTest(message=message):
                    result = asyncio.run(
                        classifier.run(
                            {
                                "message": message,
                                "raw_message": message,
                                "language": "vi",
                                "history": [],
                            }
                        )
                    )
                    self.assertEqual(result.intent, expected)

    def test_action_allowlist_separates_search_and_recommendation(self):
        self.assertIn("recommend_products", ACTION_TYPES)
        self.assertEqual(INTENT_ACTIONS["PRODUCT.RECOMMEND"], "recommend_products")
        self.assertEqual(INTENT_ACTIONS["PRODUCT.SEARCH"], "search_products")

    def test_orchestrator_builds_category_brand_skin_and_price_arguments(self):
        cases = [
            (
                "Gợi ý serum.",
                {"product_category": "serum"},
                {"product_category": "serum"},
            ),
            (
                "Gợi ý sản phẩm CeraVe.",
                {"brand": "cerave"},
                {"brand": "cerave"},
            ),
            (
                "Da dầu, nên dùng serum nào?",
                {"skin_type": "da dầu", "product_category": "serum"},
                {"skin_type": "da dầu", "product_category": "serum"},
            ),
            (
                "Gợi ý serum dưới 300k.",
                {"product_category": "serum", "budget_max": 300000},
                {"product_category": "serum", "max_price": 300000},
            ),
            (
                "Tìm kem dưỡng từ 100k đến 300k để tham khảo.",
                {
                    "product_category": "kem dưỡng",
                    "budget_min": 100000,
                    "budget_max": 300000,
                },
                {
                    "product_category": "kem dưỡng",
                    "min_price": 100000,
                    "max_price": 300000,
                },
            ),
        ]
        for message, entities, expected in cases:
            with self.subTest(message=message):
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.RECOMMEND",
                        "confidence": 0.9,
                        "entities": entities,
                    },
                    message,
                )
                self.assertEqual(plan["actions"][0]["action_type"], "recommend_products")
                arguments = plan["actions"][0]["arguments"]
                for key, value in expected.items():
                    self.assertEqual(arguments[key], value)

    def test_orchestrator_clarifies_broad_or_ambiguous_requests(self):
        for message, entities in (
            ("Gợi ý giúp mình.", {}),
            ("Gợi ý serum dưới 300.", {"product_category": "serum"}),
            (
                "Gợi ý serum.",
                {"product_category": ["serum", "kem dưỡng"]},
            ),
        ):
            with self.subTest(message=message):
                plan = self.orchestrator.orchestrate(
                    {
                        "intent": "PRODUCT.RECOMMEND",
                        "confidence": 0.9,
                        "entities": entities,
                    },
                    message,
                )
                self.assertTrue(plan["requires_clarification"])
                self.assertEqual(plan["actions"], [])

    def test_budget_requires_supported_unit_and_range_semantics(self):
        classifier = IntentClassifier()
        for message in (
            "Gợi ý serum dưới 300.",
            "Gợi ý serum khoảng 300k.",
            "Gợi ý serum dưới $300.",
        ):
            with self.subTest(message=message), patch.dict(
                os.environ, {"GROQ_API_KEY": ""}
            ):
                result = asyncio.run(
                    classifier.run(
                        {
                            "message": message,
                            "raw_message": message,
                            "language": "vi",
                            "history": [],
                        }
                    )
                )
                plan = self.orchestrator.orchestrate(
                    result.to_dict(),
                    message,
                )
                self.assertTrue(plan["requires_clarification"])
                self.assertEqual(plan["actions"], [])

    def test_other_constraints_are_retained_but_not_used_as_filters(self):
        message = "Gợi ý serum niacinamide cho da mụn, cấp ẩm."
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.RECOMMEND",
                "confidence": 0.9,
                "entities": {
                    "product_category": "serum",
                    "ingredient": "niacinamide",
                    "skin_concern": "mụn",
                    "product_function": "cấp ẩm",
                },
            },
            message,
        )
        constraints = plan["actions"][0]["arguments"]["other_constraints"]
        self.assertEqual(
            {constraint["type"] for constraint in constraints},
            {"ingredient", "skin_concern", "product_function"},
        )

    def test_category_filter_is_resolved_and_passed_to_backend(self):
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append((url, params))
            if url.endswith("/filters"):
                return _filters_response()
            return _products_response([_product(1, "Serum A")])

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            result = backend_client.recommend_products(
                "Gợi ý serum.",
                product_category="serum",
            )
        self.assertEqual(result["items"][0]["product"]["name"], "Serum A")
        self.assertEqual(calls[1][1]["category"], "serum")
        self.assertEqual(calls[1][1]["limit"], backend_client.RECOMMENDATION_PAGE_SIZE)

    def test_brand_and_skin_type_are_verified_preferences_not_hard_filters(self):
        product = _product(1, "Serum A", brand="La Roche-Posay", skin_type="Da dầu")
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append((url, params))
            if url.endswith("/filters"):
                return _filters_response()
            if url.endswith("/skintypes"):
                return _skin_types_response()
            return _products_response([product])

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            result = backend_client.recommend_products(
                "Gợi ý serum La Roche-Posay cho da dầu.",
                skin_type="da dầu",
                brand="la roche-posay",
                product_category="serum",
            )
        product_params = calls[-1][1]
        self.assertNotIn("brand", product_params)
        self.assertNotIn("skintype", product_params)
        self.assertEqual(
            result["items"][0]["matched_preferences"],
            ["brand", "skin_type"],
        )

    def test_recommendation_resolves_backend_brand_fields_and_combined_skin_type(self):
        skin_type = "Da dầu/Hỗn hợp dầu"
        product = _product(
            1,
            "Serum A",
            brand="La Roche-Posay",
            skin_type=skin_type,
        )

        def fake_request(url, params=None, **kwargs):
            if url.endswith("/filters"):
                return FakeResponse(
                    {
                        "success": True,
                        "data": {
                            "categories": [
                                {
                                    "Category_ID": 1,
                                    "CategoryName": "Serum",
                                    "alias": "serum",
                                }
                            ],
                            "brands": [
                                {
                                    "Brand_ID": 4,
                                    "BrandName": "La Roche-Posay",
                                    "alias": "la-roche-posay",
                                }
                            ],
                        },
                    }
                )
            if url.endswith("/skintypes"):
                return _skin_types_response((skin_type,))
            return _products_response([product])

        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=fake_request,
        ):
            result = backend_client.recommend_products(
                "Gợi ý serum La Roche-Posay cho da dầu.",
                skin_type=skin_type,
                brand="La Roche-Posay",
                product_category="serum",
            )

        self.assertEqual(
            result["resolved_preferences"],
            {"brand": "La Roche-Posay", "skin_type": skin_type},
        )
        self.assertEqual(result["unresolved_preferences"], [])
        self.assertEqual(
            result["items"][0]["matched_preferences"],
            ["brand", "skin_type"],
        )

    def test_unmatched_skin_type_is_not_sent_or_counted_as_a_match(self):
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append((url, params))
            if url.endswith("/skintypes"):
                return _skin_types_response(("Da khô",))
            return _products_response([_product(1, "Serum A", skin_type="Da dầu")])

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            result = backend_client.recommend_products(
                "Gợi ý cho da nhạy cảm.",
                skin_type="da nhạy cảm",
            )
        self.assertNotIn("skintype", calls[-1][1])
        self.assertEqual(result["items"][0]["matched_preferences"], [])
        self.assertEqual(
            result["unresolved_preferences"],
            [{"field": "skin_type", "value": "da nhạy cảm"}],
        )

    def test_unverified_category_is_rejected_before_product_search(self):
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append(url)
            return _filters_response()

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            with self.assertRaises(UnsupportedRecommendationFilterError):
                backend_client.recommend_products(
                    "Gợi ý serum.",
                    product_category="invented category",
                )
        self.assertEqual(len(calls), 1)

    def test_maximum_and_minimum_price_filters_and_local_guard(self):
        products = [
            _product(1, "In range", price=350000),
            _product(2, "Over max", price=650000),
            _product(3, "Under min", price=90000),
            _product(4, "Unknown price", price=None),
        ]
        captured = []

        def fake_request(url, params=None, **kwargs):
            captured.append(params)
            return _products_response(products)

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            result = backend_client.recommend_products(
                "Serum từ 100k đến 500k.",
                min_price=100000,
                max_price=500000,
            )
        self.assertEqual(captured[0]["minPrice"], 100000)
        self.assertEqual(captured[0]["maxPrice"], 500000)
        self.assertEqual([item["product"]["name"] for item in result["items"]], ["In range"])

    def test_no_matching_products_returns_empty_list(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_products_response([]),
        ):
            result = backend_client.recommend_products(
                "Gợi ý dưới 300k.",
                max_price=300000,
            )
        self.assertEqual(result["items"], [])

    def test_preferences_rank_by_verified_match_count_and_keep_backend_order_on_ties(self):
        products = [
            _product(1, "Brand and skin", brand="CeraVe", skin_type="Da dầu"),
            _product(2, "Brand only", brand="CeraVe", skin_type="Da khô"),
            _product(3, "Skin only", brand="Other", skin_type="Da dầu"),
            _product(4, "No preference match", brand="Other", skin_type="Da khô"),
            _product(5, "Tied candidate", brand="Other", skin_type="Da khô"),
        ]
        responses = [
            _filters_response(),
            _skin_types_response(),
            _products_response(products),
        ]
        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=responses,
        ):
            result = backend_client.recommend_products(
                "Gợi ý sản phẩm CeraVe cho da dầu.",
                brand="cerave",
                skin_type="da dầu",
            )
        self.assertEqual(
            [item["product"]["name"] for item in result["items"]],
            [
                "Brand and skin",
                "Brand only",
                "Skin only",
                "No preference match",
                "Tied candidate",
            ],
        )
        self.assertEqual(result["items"][0]["matched_preferences"], ["brand", "skin_type"])

    def test_pagination_is_bounded_and_fetches_only_required_pages(self):
        calls = []
        first_page = [_product(index, f"Product {index}") for index in range(1, 101)]
        second_page = [_product(101, "Product 101")]

        def fake_request(url, params=None, **kwargs):
            calls.append(params["page"])
            if params["page"] == 1:
                return _products_response(first_page, total=101)
            return _products_response(second_page, total=101)

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            result = backend_client.recommend_products(
                "Gợi ý dưới 300k.",
                max_price=300000,
            )
        self.assertEqual(calls, [1, 2])
        self.assertEqual(len(result["items"]), 10)

    def test_pagination_limit_fails_without_scanning_extra_pages(self):
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append(params["page"])
            return _products_response(
                [_product(index, f"Product {index}") for index in range(1, 101)],
                total=backend_client.RECOMMENDATION_PAGE_SIZE
                * backend_client.RECOMMENDATION_MAX_PAGES
                + 1,
            )

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            with self.assertRaises(RecommendationSearchTooBroadError):
                backend_client.recommend_products(
                    "Gợi ý dưới 300k.",
                    max_price=300000,
                )
        self.assertEqual(calls, [1])

    def test_backend_invalid_json_and_malformed_payload_are_rejected(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=FakeResponse(invalid_json=True),
        ):
            with self.assertRaises(InvalidBackendResponseError):
                backend_client.recommend_products(
                    "Gợi ý dưới 300k.",
                    max_price=300000,
                )
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=FakeResponse({"success": True, "data": []}),
        ):
            with self.assertRaises(InvalidBackendResponseError):
                backend_client.recommend_products(
                    "Gợi ý dưới 300k.",
                    max_price=300000,
                )

    def test_executor_maps_timeout_http_and_invalid_json_failures(self):
        plan = self._plan()
        with patch.object(executor_module, "recommend_products", side_effect=requests.Timeout()):
            timeout_result = Executor().execute(plan)
        self.assertEqual(timeout_result["actions"][0]["error_code"], "BACKEND_UNAVAILABLE")

        plan = self._plan()
        with patch.object(
            executor_module,
            "recommend_products",
            side_effect=requests.HTTPError("backend error"),
        ):
            http_result = Executor().execute(plan)
        self.assertEqual(http_result["actions"][0]["error_code"], "BACKEND_REJECTED")

        plan = self._plan()
        with patch.object(
            executor_module,
            "recommend_products",
            side_effect=InvalidBackendResponseError("bad response"),
        ):
            invalid_result = Executor().execute(plan)
        self.assertEqual(
            invalid_result["actions"][0]["error_code"],
            "INVALID_BACKEND_RESPONSE",
        )

    def test_executor_rejects_invalid_entity_types_and_price_ranges(self):
        invalid_arguments = [
            {
                "query": "recommend",
                "skin_type": ["Da dầu"],
                "product_category": None,
                "brand": None,
                "min_price": None,
                "max_price": None,
                "other_constraints": [],
            },
            {
                "query": "recommend",
                "skin_type": None,
                "product_category": "serum",
                "brand": None,
                "min_price": 400000,
                "max_price": 300000,
                "other_constraints": [],
            },
            {
                "query": "recommend",
                "skin_type": None,
                "product_category": "serum",
                "brand": None,
                "min_price": None,
                "max_price": None,
                "other_constraints": [{"type": [], "values": ["x"]}],
            },
        ]
        for arguments in invalid_arguments:
            with self.subTest(arguments=arguments):
                plan = self._plan(arguments=arguments)
                with patch.object(executor_module, "recommend_products") as tool:
                    result = Executor().execute(plan)
                tool.assert_not_called()
                self.assertEqual(
                    result["actions"][0]["error_code"],
                    "INVALID_ARGUMENTS",
                )

    def test_executor_rejects_malformed_recommendation_result(self):
        with patch.object(
            executor_module,
            "recommend_products",
            return_value={"items": [{"product": {}, "matched_preferences": []}]},
        ):
            result = Executor().execute(self._plan())
        self.assertEqual(
            result["actions"][0]["error_code"],
            "INVALID_BACKEND_RESPONSE",
        )

    def test_no_extra_option_or_product_request_is_made(self):
        calls = []

        def fake_request(url, params=None, **kwargs):
            calls.append((url, params))
            if url.endswith("/filters"):
                return _filters_response()
            return _products_response([_product(1, "Serum A")])

        with patch.object(backend_client, "_request_with_retry", side_effect=fake_request):
            backend_client.recommend_products(
                "Gợi ý serum.",
                product_category="serum",
            )
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[-1][1]["page"], 1)

    def test_recommendation_response_uses_only_verified_reasons(self):
        reply = ResponseGenerator._format_recommendation_result(
            {
                "items": [
                    {
                        "product": {
                            "name": "Serum A",
                            "Brands": "CeraVe",
                            "price": 250000,
                            "pricesale": None,
                            "size": "30ml",
                            "skintype": "Da dầu",
                            "ingredients": "Niacinamide",
                        },
                        "matched_preferences": [],
                    }
                ],
                "applied_filters": {
                    "product_category": "Serum",
                    "min_price": None,
                    "max_price": 300000,
                },
                "resolved_preferences": {"brand": None, "skin_type": "Da dầu"},
                "unresolved_preferences": [],
                "other_constraints": [
                    {"type": "ingredient", "values": ["niacinamide"]},
                    {"type": "skin_concern", "values": ["mụn"]},
                ],
            }
        )
        self.assertIn("Serum A", reply)
        self.assertIn("250.000 VNĐ", reply)
        self.assertIn("đúng danh mục Serum", reply)
        self.assertIn("giá không vượt 300.000 VNĐ", reply)
        self.assertNotIn("thương hiệu khớp", reply)
        self.assertNotIn("loại da khớp", reply)
        self.assertIn(
            "chưa lọc hoặc xác minh tiêu chí thành phần (niacinamide), "
            "vấn đề da (mụn)",
            reply,
        )
        self.assertIn("chưa dùng để lọc", reply)

    def test_recommendation_response_does_not_ignore_hard_constraints(self):
        reply = ResponseGenerator._format_recommendation_result(
            {
                "items": [],
                "applied_filters": {
                    "product_category": "Kem dưỡng",
                    "min_price": None,
                    "max_price": 300000,
                },
                "resolved_preferences": {},
                "unresolved_preferences": [],
                "other_constraints": [],
            }
        )
        self.assertIn("không nới lỏng", reply)

    def test_search_products_remains_a_distinct_action(self):
        search_result = {
            "items": [{"name": "Search result"}],
            "product_type": None,
            "attributes": [],
        }
        with patch.object(
            executor_module,
            "search_catalog",
            return_value=search_result,
        ) as search, patch.object(executor_module, "recommend_products") as recommend:
            result = Executor().execute(
                self._plan(
                    action_type="search_products",
                    arguments={"query": "tìm serum", "entities": {}},
                )
            )
        search.assert_called_once_with("tìm serum")
        recommend.assert_not_called()
        self.assertEqual(result["actions"][0]["action_type"], "search_products")

    def test_recommendation_multi_intent_respects_limit_and_deduplication(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.RECOMMEND",
                "confidence": 0.9,
                "entities": {"product_category": "serum"},
                "secondary_intents": [
                    "CLINIC.SERVICE",
                    "PRODUCT.SEARCH",
                    "PRODUCT.RECOMMEND",
                ],
            },
            "Gợi ý serum và dịch vụ soi da.",
        )
        self.assertLessEqual(len(plan["actions"]), MAX_ACTIONS_PER_REQUEST)
        self.assertEqual(
            [action["action_type"] for action in plan["actions"]],
            ["recommend_products", "search_services"],
        )

        calls = []

        def recommend(**kwargs):
            calls.append("recommend")
            return {
                "items": [
                    {
                        "product": {"name": "Serum A"},
                        "matched_preferences": [],
                    }
                ],
                "applied_filters": {},
                "unresolved_preferences": [],
            }

        def services(query):
            calls.append("service")
            return [{"servicename": "Soi da"}]

        with patch.object(executor_module, "recommend_products", side_effect=recommend), patch.object(
            executor_module,
            "search_services",
            side_effect=services,
        ):
            result = Executor().execute(plan)
        self.assertEqual(calls, ["recommend", "service"])
        self.assertEqual(result["status"], "success")

    def test_recommendation_partial_success_is_preserved(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.RECOMMEND",
                "confidence": 0.9,
                "entities": {"product_category": "serum"},
                "secondary_intents": ["CLINIC.SERVICE"],
            },
            "Gợi ý serum và dịch vụ soi da.",
        )
        with patch.object(
            executor_module,
            "recommend_products",
            side_effect=requests.Timeout(),
        ), patch.object(
            executor_module,
            "search_services",
            return_value=[{"servicename": "Soi da"}],
        ):
            result = Executor().execute(plan)
        self.assertEqual(result["status"], "partial_success")
        self.assertFalse(result["actions"][0]["success"])
        self.assertTrue(result["actions"][1]["success"])

