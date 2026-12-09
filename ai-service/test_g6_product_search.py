import asyncio
import os
import unittest
from unittest.mock import AsyncMock, patch

import requests

from agents import executor as executor_module
from agents.executor import Executor
from agents.intent_classifier import (
    IntentClassifier,
    _extract_budget_entities,
    extract_entities,
)
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator
from tools import backend_client
from tools.backend_client import (
    InvalidBackendResponseError,
    UnsupportedCatalogFilterError,
)


class FakeResponse:
    def __init__(self, payload, status_code=200):
        self.payload = payload
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            response = requests.Response()
            response.status_code = self.status_code
            raise requests.HTTPError(response=response)

    def json(self):
        return self.payload


def _product(product_id, name, **overrides):
    product = {
        "product_id": product_id,
        "name": name,
        "Brands": "CeraVe",
        "price": 350000,
        "pricesale": None,
        "size": "50ml",
        "unit": "chai",
        "skintype": "Da dầu",
        "ingredients": "Water, Niacinamide",
        "productfunction": "Cấp ẩm",
        "description": "Dưỡng ẩm",
        "usageguide": "Dùng hằng ngày",
        "sku": f"SKU-{product_id}",
        "barcode": f"BAR-{product_id}",
    }
    product.update(overrides)
    return product


def _page(products, total=None):
    return FakeResponse(
        {
            "success": True,
            "data": products,
            "total": len(products) if total is None else total,
        }
    )


def _options():
    return FakeResponse(
        {
            "success": True,
            "data": {
                "categories": [
                    {
                        "Category_ID": 1,
                        "CategoryName": "Serum",
                        "alias": "serum",
                    },
                    {
                        "Category_ID": 2,
                        "CategoryName": "Kem chống nắng",
                        "alias": "kem-chong-nang",
                    },
                ],
                "brands": [
                    {
                        "Brand_ID": 10,
                        "BrandName": "La Roche-Posay",
                        "alias": "la-roche-posay",
                    },
                    {
                        "Brand_ID": 11,
                        "BrandName": "CeraVe",
                        "alias": "cerave",
                    },
                ],
            },
        }
    )


def _skin_types(values=("Da dầu", "Da khô", "Da hỗn hợp")):
    return FakeResponse(
        {"success": True, "data": [{"skintype": value} for value in values]}
    )


def _plan(arguments=None):
    arguments = arguments or {
        "query": "tìm serum",
        "entities": {},
        "criteria": {"product_category": "serum"},
    }
    action = {
        "action_id": "action-1",
        "action_type": "search_products",
        "source_intent": "PRODUCT.SEARCH",
        "tool_name": "search_catalog",
        "arguments": arguments,
        "required": True,
        "status": "pending",
    }
    return {
        "primary_intent": "PRODUCT.SEARCH",
        "intent": "PRODUCT.SEARCH",
        "confidence": 0.9,
        "secondary_intents": [],
        "requires_clarification": False,
        "actions": [action],
        "action": "search_products",
        "tool_args": arguments,
        "response_mode": "catalog",
    }


class G6ProductSearchIntentTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = Orchestrator()

    def _search_plan(self, message, entities=None, context=None):
        entities = extract_entities(message) if entities is None else entities
        return self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.95,
                "entities": entities,
                "secondary_intents": [],
            },
            message,
            context=context,
        )

    def test_01_serum_category_is_extracted(self):
        plan = self._search_plan("Tìm serum")
        self.assertEqual(
            plan["actions"][0]["arguments"]["criteria"]["product_category"],
            "serum",
        )

    def test_02_sunscreen_and_skin_type_are_separate_filters(self):
        plan = self._search_plan("Tìm kem chống nắng cho da dầu")
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["product_category"], "kem chống nắng")
        self.assertEqual(criteria["skin_type"], "da dầu")
        self.assertNotIn("da dầu", criteria.get("skin_concerns", []))

    def test_03_brand_is_extracted(self):
        plan = self._search_plan("Tìm sản phẩm của La Roche-Posay")
        self.assertEqual(
            plan["actions"][0]["arguments"]["criteria"]["brand"],
            "la roche-posay",
        )

    def test_04_category_alias_is_extracted(self):
        self.assertEqual(
            extract_entities("Tìm sữa rửa mặt")["product_category"],
            "sữa rửa mặt",
        )

    def test_05_skin_type_only_is_not_a_skin_concern(self):
        entities = extract_entities("Tìm sản phẩm cho da nhạy cảm")
        self.assertEqual(entities["skin_type"], "da nhạy cảm")
        self.assertNotIn("skin_concern", entities)

    def test_06_under_budget_is_a_hard_maximum(self):
        plan = self._search_plan("Tìm serum dưới 300k")
        self.assertEqual(
            plan["actions"][0]["arguments"]["criteria"]["max_price"],
            300000,
        )

    def test_07_explicit_range_is_preserved(self):
        plan = self._search_plan("Tìm kem dưỡng từ 200k đến 400k")
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["min_price"], 200000)
        self.assertEqual(criteria["max_price"], 400000)

    def test_08_ingredient_uses_local_backend_data_constraint(self):
        plan = self._search_plan("Tìm serum niacinamide")
        self.assertEqual(
            plan["actions"][0]["arguments"]["criteria"]["ingredients"],
            ["niacinamide"],
        )

    def test_09_exclusion_is_not_claimed_without_complete_data(self):
        plan = self._search_plan("Tìm kem chống nắng không nâng tone")
        self.assertTrue(plan["requires_clarification"])
        self.assertEqual(plan["actions"], [])
        self.assertIn("chưa đủ", plan["clarification_message"])

    def test_10_category_brand_and_price_combine(self):
        plan = self._search_plan(
            "Tìm kem chống nắng La Roche-Posay từ 300k đến 500k"
        )
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["product_category"], "kem chống nắng")
        self.assertEqual(criteria["brand"], "la roche-posay")
        self.assertEqual(criteria["min_price"], 300000)
        self.assertEqual(criteria["max_price"], 500000)

    def test_price_qualifiers_do_not_become_product_name_search_text(self):
        for message in (
            "Tìm serum dưới 300k",
            "Tìm kem dưỡng từ 200k đến 400k",
            "Tìm kem chống nắng La Roche-Posay từ 300k đến 500k",
            "Tìm kem chống nắng cho da dầu dưới 500.000 đồng",
        ):
            with self.subTest(message=message):
                plan = self._search_plan(message)
                self.assertNotIn(
                    "search_text",
                    plan["actions"][0]["arguments"]["criteria"],
                )

    def test_delivery_fee_phrase_does_not_trigger_unknown_brand_clarification(self):
        message = "Tìm serum và cho biết phí giao hàng."
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.95,
                "entities": extract_entities(message),
                "secondary_intents": ["FAQ.SHIPPING"],
            },
            message,
        )
        self.assertEqual(
            [action["action_type"] for action in plan["actions"]],
            ["search_products"],
        )
        self.assertEqual(plan["template_intents"], ["FAQ.SHIPPING"])
        self.assertFalse(plan["requires_clarification"])

    def test_11_unaccented_query_is_understood(self):
        entities = extract_entities(
            "tim kem chong nang cho da dau duoi 300k"
        )
        self.assertEqual(entities["product_category"], "kem chống nắng")
        self.assertEqual(entities["skin_type"], "da dầu")
        self.assertEqual(entities["budget_max"], 300000)

    def test_12_small_typo_in_category_is_recovered(self):
        plan = self._search_plan("Tìm serrm")
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["product_category"], "serum")
        self.assertNotIn("search_text", criteria)

    def test_39_recognized_aliases_are_not_reused_as_product_name_queries(self):
        plan = self._search_plan("Tìm serum BHA của LRP")
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["ingredients"], ["salicylic acid"])
        self.assertEqual(criteria["brand"], "la roche-posay")
        self.assertNotIn("search_text", criteria)

    def test_13_cheaper_follow_up_requires_one_prior_product_price(self):
        history = [
            {"role": "user", "content": "Tìm serum dưới 300k"},
            {
                "role": "assistant",
                "content": "Kết quả:\n- Serum A\n- Giá: 250.000 VNĐ",
            },
        ]
        plan = self._search_plan(
            "Có loại nào rẻ hơn không?",
            context={
                "has_assistant_context": True,
                "follow_up_candidate": True,
                "conversation_history": history,
            },
        )
        criteria = plan["actions"][0]["arguments"]["criteria"]
        self.assertEqual(criteria["product_category"], "serum")
        self.assertEqual(criteria["max_price"], 249999)

    def test_38_lower_price_follow_up_uses_the_previous_product_price(self):
        history = [
            {"role": "user", "content": "Tìm serum dưới 300k"},
            {"role": "assistant", "content": "Serum A — Giá: 250.000 VNĐ"},
        ]
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.95,
                "entities": {},
                "secondary_intents": [],
            },
            "Có sản phẩm giá thấp hơn không?",
            context={
                "has_assistant_context": True,
                "follow_up_candidate": True,
            },
            history=history,
        )
        self.assertEqual(
            plan["actions"][0]["arguments"]["criteria"]["max_price"],
            249999,
        )

    def test_14_ambiguous_budget_requests_clarification(self):
        plan = self._search_plan("Tìm serum khoảng 300k")
        self.assertTrue(plan["requires_clarification"])
        self.assertEqual(plan["actions"], [])

    def test_15_vague_product_search_does_not_call_backend(self):
        plan = self._search_plan("Tìm sản phẩm")
        self.assertTrue(plan["requires_clarification"])
        self.assertEqual(plan["actions"], [])

    def test_16_reversed_price_range_is_not_silently_sorted(self):
        result = _extract_budget_entities("Tìm serum từ 400k đến 200k")
        self.assertEqual(result["budget_parse_error"], "invalid_range")

    def test_37_classifier_fast_path_handles_search_without_search_verb(self):
        classifier = IntentClassifier()
        cases = [
            ("kem chống nắng cho da dầu", "PRODUCT.SEARCH"),
            ("serum niacinamide", "PRODUCT.SEARCH"),
            ("serum có hợp da dầu không", "PRODUCT.DETAIL"),
            ("gợi ý serum", "PRODUCT.RECOMMEND"),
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


class G6ProductSearchBackendTests(unittest.TestCase):
    def test_17_dynamic_filters_and_price_params_follow_backend_contract(self):
        calls = []

        def request(url, params=None, **kwargs):
            calls.append((url, params or {}))
            if url.endswith("/api/products/filters"):
                return _options()
            if url.endswith("/api/products/skintypes"):
                return _skin_types()
            return _page(
                [
                    _product(
                        1,
                        "Anthelios UVMune",
                        Brands="La Roche-Posay",
                    )
                ]
            )

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            result = backend_client.search_catalog(
                "Tìm kem chống nắng La Roche-Posay cho da dầu từ 300k đến 500k",
                {
                    "product_category": "kem chống nắng",
                    "brand": "la roche-posay",
                    "skin_type": "da dầu",
                    "min_price": 300000,
                    "max_price": 500000,
                },
            )

        params = next(params for url, params in calls if url.endswith("/api/products"))
        self.assertEqual(params["category"], "kem-chong-nang")
        self.assertEqual(params["brand"], "la-roche-posay")
        self.assertEqual(params["skintype"], "Da dầu")
        self.assertEqual(params["minPrice"], "300000")
        self.assertEqual(params["maxPrice"], "500000")
        self.assertEqual(params["page"], 1)
        self.assertEqual(params["limit"], 100)
        self.assertLessEqual(
            set(params),
            {"category", "brand", "skintype", "minPrice", "maxPrice", "search", "page", "limit"},
        )
        self.assertEqual(result["items"][0]["name"], "Anthelios UVMune")

    def test_known_product_type_uses_search_when_backend_has_no_exact_category(self):
        calls = []

        def request(url, params=None, **kwargs):
            calls.append((url, params or {}))
            if url.endswith("/api/products/filters"):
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
                            "brands": [],
                        },
                    }
                )
            if params and params.get("search"):
                return _page([])
            return _page(
                [
                    _product(1, "Kem lót Maybelline Kiềm Dầu"),
                    _product(2, "Kem chống nắng Anthelios"),
                ]
            )

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            result = backend_client.search_catalog(
                "Tìm kem chống nắng",
                {"product_category": "kem chống nắng"},
            )

        params = next(params for url, params in calls if url.endswith("/api/products"))
        self.assertNotIn("category", params)
        self.assertEqual(params["search"], "kem chống nắng")
        self.assertNotIn("product_category", result["applied_filters"])
        self.assertEqual(
            [item["name"] for item in result["items"]],
            ["Kem chống nắng Anthelios"],
        )

    def test_skin_type_component_uses_a_unique_combined_backend_option(self):
        calls = []

        def request(url, params=None, **kwargs):
            calls.append((url, params or {}))
            if url.endswith("/api/products/skintypes"):
                return _skin_types(("Da dầu/Hỗn hợp dầu",))
            return _page(
                [
                    _product(
                        1,
                        "Kem dưỡng da dầu",
                        skintype="Da dầu/Hỗn hợp dầu",
                    )
                ]
            )

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            result = backend_client.search_catalog(
                "sản phẩm da dầu",
                {"skin_type": "da dầu"},
            )

        product_params = next(
            params for url, params in calls if url.endswith("/api/products")
        )
        self.assertEqual(product_params["skintype"], "Da dầu/Hỗn hợp dầu")
        self.assertEqual(
            result["applied_filters"]["skin_type"],
            "Da dầu/Hỗn hợp dầu",
        )
        self.assertEqual(result["items"][0]["name"], "Kem dưỡng da dầu")

    def test_ambiguous_skin_type_component_still_requires_clarification(self):
        def request(url, params=None, **kwargs):
            return _skin_types(("Da dầu/Hỗn hợp dầu", "Da dầu/Da thường"))

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            with self.assertRaises(UnsupportedCatalogFilterError):
                backend_client.search_catalog(
                    "sản phẩm da dầu",
                    {"skin_type": "da dầu"},
                )

    def test_41_english_skin_type_maps_to_exact_backend_value(self):
        calls = []

        def request(url, params=None, **kwargs):
            calls.append((url, params or {}))
            if url.endswith("/api/products/skintypes"):
                return _skin_types(("Da dầu",))
            return _page([_product(1, "Serum A")])

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            result = backend_client.search_catalog(
                "serum for oily skin",
                {"skin_type": "oily skin"},
            )
        params = next(params for url, params in calls if url.endswith("/api/products"))
        self.assertEqual(params["skintype"], "Da dầu")
        self.assertEqual(result["items"][0]["name"], "Serum A")

    def test_42_mismatched_brand_result_is_removed_by_hard_filter(self):
        def request(url, params=None, **kwargs):
            if url.endswith("/api/products/filters"):
                return _options()
            return _page([_product(1, "Serum A", Brands="CeraVe")])

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            result = backend_client.search_catalog(
                "serum của La Roche-Posay",
                {"brand": "la roche-posay"},
            )
        self.assertEqual(result["items"], [])
        self.assertEqual(result["matched_count"], 0)

    def test_19_ingredient_filter_uses_backend_fields_and_no_fake_matches(self):
        products = [
            _product(1, "Serum A", ingredients="Water, Niacinamide"),
            _product(2, "Serum B", ingredients="Water, Vitamin C"),
        ]
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_page(products),
        ):
            result = backend_client.search_catalog(
                "Tìm serum niacinamide",
                {"ingredients": ["niacinamide"]},
            )
        self.assertEqual([item["name"] for item in result["items"]], ["Serum A"])

    def test_20_price_constraints_are_rechecked_locally(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_page([_product(1, "Serum A", price=450000)]),
        ):
            result = backend_client.search_catalog(
                "Tìm serum dưới 300k",
                {"max_price": 300000},
            )
        self.assertEqual(result["items"], [])
        self.assertEqual(result["matched_count"], 0)

    def test_21_exclusions_are_rejected_before_backend_search(self):
        with patch.object(backend_client, "_request_with_retry") as request:
            with self.assertRaises(UnsupportedCatalogFilterError):
                backend_client.search_catalog(
                    "Tìm sản phẩm không chứa hương liệu",
                    {"excluded_ingredients": ["fragrance"]},
                )
        request.assert_not_called()

    def test_22_backend_empty_result_stays_empty(self):
        def request(url, params=None, **kwargs):
            if url.endswith("/api/products/filters"):
                return _options()
            return _page([])

        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=request,
        ):
            result = backend_client.search_catalog(
                "Tìm serum",
                {"product_category": "serum"},
            )
        self.assertEqual(result["items"], [])
        self.assertEqual(result["matched_count"], 0)

    def test_23_sku_or_barcode_can_be_verified_from_full_product_payload(self):
        empty_search = _page([])
        catalog = _page(
            [_product(1, "Sunscreen A", sku="SKU-ABC123", barcode="8901234567890")]
        )
        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=[empty_search, catalog],
        ):
            result = backend_client.search_catalog(
                "SKU-ABC123",
                {"search_text": "SKU-ABC123"},
            )
        self.assertEqual(result["items"][0]["sku"], "SKU-ABC123")
        self.assertEqual(result["match_type"], "accent_or_identifier")

    def test_24_pagination_collects_all_pages_without_duplicates(self):
        first_page = [_product(index, f"Product {index}") for index in range(1, 101)]
        second_page = [_product(101, "Product 101")]

        def request(url, params=None, **kwargs):
            return _page(first_page, 101) if params["page"] == 1 else _page(second_page, 101)

        with patch.object(backend_client, "_request_with_retry", side_effect=request):
            products, total = backend_client._fetch_catalog_products({})
        self.assertEqual(total, 101)
        self.assertEqual(len(products), 101)
        self.assertEqual(len({item["product_id"] for item in products}), 101)

    def test_25_missing_product_fields_are_reported_as_invalid_backend_data(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_page([{"product_id": 1}]),
        ):
            with self.assertRaises(InvalidBackendResponseError):
                backend_client._fetch_catalog_products({})

    def test_32_unaccented_product_name_uses_local_exact_fallback(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=[
                _page([]),
                _page([_product(1, "Kem chống nắng dưỡng ẩm")]),
            ],
        ):
            result = backend_client.search_catalog(
                "kem chong nang duong am",
                {"search_text": "kem chong nang duong am"},
            )
        self.assertEqual(result["items"][0]["name"], "Kem chống nắng dưỡng ẩm")
        self.assertEqual(result["match_type"], "accent_or_identifier")

    def test_33_fuzzy_product_name_is_returned_as_unconfirmed_candidate(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            side_effect=[
                _page([]),
                _page([_product(1, "Anthelios UVMune")]),
            ],
        ):
            result = backend_client.search_catalog(
                "Anthelioz UVMune",
                {"search_text": "Anthelioz UVMune"},
            )
        self.assertEqual(result["match_type"], "fuzzy")
        self.assertTrue(result["clarification_required"])

    def test_34_multiple_name_matches_require_customer_choice(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_page(
                [
                    _product(1, "Anthelios UVMune 400"),
                    _product(2, "Anthelios Oil Control"),
                ]
            ),
        ):
            result = backend_client.search_catalog(
                "Anthelios",
                {"search_text": "Anthelios"},
            )
        self.assertTrue(result["clarification_required"])
        self.assertEqual(result["matched_count"], 2)

    def test_35_missing_ingredient_metadata_is_not_treated_as_a_match(self):
        with patch.object(
            backend_client,
            "_request_with_retry",
            return_value=_page([{"product_id": 1, "name": "Serum A"}]),
        ):
            result = backend_client.search_catalog(
                "serum niacinamide",
                {"ingredients": ["niacinamide"]},
            )
        self.assertEqual(result["items"], [])
        self.assertEqual(result["unverified_filter_count"], 1)


class G6ProductSearchPipelineTests(unittest.TestCase):
    def test_26_backend_timeout_is_not_returned_as_empty_results(self):
        with patch.object(
            executor_module,
            "search_catalog",
            side_effect=requests.Timeout(),
        ):
            result = Executor().execute(_plan())
        self.assertEqual(result["actions"][0]["error_code"], "BACKEND_UNAVAILABLE")
        self.assertNotEqual(result["actions"][0]["data"], {"items": []})

    def test_27_backend_http_500_is_reported_as_unavailable(self):
        response = requests.Response()
        response.status_code = 500
        error = requests.HTTPError(response=response)
        with patch.object(executor_module, "search_catalog", side_effect=error):
            result = Executor().execute(_plan())
        self.assertEqual(result["actions"][0]["error_code"], "BACKEND_UNAVAILABLE")

    def test_28_invalid_search_arguments_are_rejected(self):
        plan = _plan(
            {
                "query": "tìm serum",
                "entities": {},
                "criteria": {
                    "product_category": "serum",
                    "unverified_filter": "unsupported",
                },
            }
        )
        with patch.object(executor_module, "search_catalog") as search:
            result = Executor().execute(plan)
        search.assert_not_called()
        self.assertEqual(result["actions"][0]["error_code"], "INVALID_ARGUMENTS")

    def test_29_product_search_does_not_call_qdrant(self):
        with patch.object(
            executor_module,
            "search_catalog",
            return_value={"items": [_product(1, "Serum A")]},
        ), patch.object(executor_module, "search_skincare") as qdrant:
            result = Executor().execute(_plan())
        qdrant.assert_not_called()
        self.assertEqual(result["status"], "success")

    def test_30_response_uses_only_backend_confirmed_product_fields(self):
        reply = ResponseGenerator._format_catalog_search_result(
            {
                "items": [
                    {
                        "name": "Serum A",
                        "Brands": "CeraVe",
                        "price": 200000,
                        "size": "30ml",
                    }
                ],
                "criteria": {},
                "applied_filters": {},
                "matched_count": 1,
            }
        )
        self.assertIn("Serum A", reply)
        self.assertIn("CeraVe", reply)
        self.assertIn("200.000 VNĐ", reply)
        self.assertIn("30ml", reply)
        self.assertNotIn("tồn kho", reply.casefold())

    def test_31_response_does_not_invent_products_for_empty_results(self):
        reply = ResponseGenerator._format_catalog_search_result(
            {
                "items": [],
                "criteria": {"max_price": 300000},
                "applied_filters": {},
                "matched_count": 0,
            }
        )
        self.assertIn("chưa tìm thấy", reply)
        self.assertNotIn("Serum", reply)

    def test_36_mixed_skincare_and_product_response_includes_both_results(self):
        generator = ResponseGenerator()
        with patch.object(
            generator,
            "_generate_skincare_response",
            new_callable=AsyncMock,
            return_value="Thông tin chăm sóc da có nguồn.",
        ):
            reply, _ = asyncio.run(
                generator._generate_action_response(
                    [
                        {
                            "action_type": "search_skincare_knowledge",
                            "success": True,
                            "data": [],
                        },
                        {
                            "action_type": "search_products",
                            "success": True,
                            "data": {
                                "items": [_product(1, "Serum A")],
                                "criteria": {},
                                "applied_filters": {},
                                "matched_count": 1,
                            },
                        },
                    ],
                    {"response_mode": "skincare_knowledge"},
                )
            )
        self.assertIn("Thông tin chăm sóc da có nguồn.", reply)
        self.assertIn("Serum A", reply)

    def test_40_mixed_catalog_and_service_response_keeps_both_results(self):
        reply, _ = asyncio.run(
            ResponseGenerator()._generate_action_response(
                [
                    {
                        "action_type": "search_products",
                        "success": True,
                        "data": {
                            "items": [_product(1, "Serum A")],
                            "criteria": {},
                            "applied_filters": {},
                            "matched_count": 1,
                        },
                    },
                    {
                        "action_type": "search_services",
                        "success": True,
                        "data": [{"servicename": "Soi da"}],
                    },
                ],
                {"response_mode": "catalog"},
            )
        )
        self.assertIn("Serum A", reply)
        self.assertIn("Soi da", reply)


if __name__ == "__main__":
    unittest.main()
