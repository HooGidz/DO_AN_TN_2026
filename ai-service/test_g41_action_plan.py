import asyncio
import unittest
from unittest.mock import AsyncMock, patch

import requests

from agents import executor as executor_module
from agents import response_generator as response_generator_module
from agents.action_plan import MAX_ACTIONS_PER_REQUEST, MIN_LLM_CONFIDENCE
from agents.executor import Executor
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator


class G41ActionPlanTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = Orchestrator()

    def _plan(self, actions, primary_intent="PRODUCT.SEARCH", secondary_intents=None, confidence=0.8):
        return {
            "primary_intent": primary_intent,
            "intent": primary_intent,
            "confidence": confidence,
            "secondary_intents": secondary_intents or [],
            "requires_clarification": False,
            "clarification_message": "",
            "reasoning_summary": "test action plan",
            "actions": actions,
            "response_mode": "catalog",
            "action": actions[0]["action_type"] if actions else "llm_fallback",
            "tool_args": actions[0]["arguments"] if actions else {},
        }

    @staticmethod
    def _action(
        action_id="action-1",
        action_type="search_products",
        source_intent="PRODUCT.SEARCH",
        tool_name="search_catalog",
        arguments=None,
        required=True,
    ):
        return {
            "action_id": action_id,
            "action_type": action_type,
            "source_intent": source_intent,
            "tool_name": tool_name,
            "arguments": arguments or {"query": "kem chống nắng", "entities": {}},
            "required": required,
            "status": "pending",
        }

    def test_primary_intent_creates_one_structured_action_and_legacy_fields(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.8,
                "entities": {"product_category": "serum", "ingredient": "niacinamide"},
                "secondary_intents": [],
            },
            "tìm serum niacinamide",
        )

        self.assertEqual(len(plan["actions"]), 1)
        action = plan["actions"][0]
        self.assertEqual(action["action_type"], "search_products")
        self.assertEqual(action["tool_name"], "search_catalog")
        self.assertEqual(action["arguments"]["entities"]["ingredient"], "niacinamide")
        self.assertEqual(action["status"], "pending")
        self.assertEqual(plan["primary_intent"], "PRODUCT.SEARCH")
        self.assertEqual(plan["action"], "search_products")
        self.assertEqual(plan["tool_args"]["query"], "tìm serum niacinamide")
        self.assertTrue(plan["reasoning_summary"])

    def test_primary_and_independent_secondary_create_two_actions(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.8,
                "entities": {},
                "secondary_intents": ["CLINIC.SERVICE"],
            },
            "tìm serum và dịch vụ soi da",
        )

        self.assertEqual(
            [action["action_type"] for action in plan["actions"]],
            ["search_products", "search_services"],
        )
        self.assertEqual([action["required"] for action in plan["actions"]], [True, False])

    def test_secondary_matching_primary_is_removed_and_action_deduplicated(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.8,
                "entities": {},
                "secondary_intents": ["PRODUCT.SEARCH", "PRODUCT.SEARCH"],
            },
            "tìm serum",
        )

        self.assertEqual(plan["secondary_intents"], [])
        self.assertEqual(len(plan["actions"]), 1)

    def test_executor_runs_two_actions_sequentially(self):
        plan = self._plan(
            [
                self._action(),
                self._action(
                    action_id="action-2",
                    action_type="search_services",
                    source_intent="CLINIC.SERVICE",
                    tool_name="search_services",
                    arguments={"query": "dịch vụ soi da", "entities": {}},
                    required=False,
                ),
            ],
            secondary_intents=["CLINIC.SERVICE"],
        )
        calls = []

        def search_products(query):
            calls.append(("products", query))
            return {"items": [{"name": "Serum X"}], "product_type": None, "attributes": []}

        def search_services(query):
            calls.append(("services", query))
            return [{"servicename": "Soi da"}]

        with patch.object(executor_module, "search_catalog", side_effect=search_products), patch.object(
            executor_module, "search_services", side_effect=search_services
        ):
            result = Executor().execute(plan)

        self.assertEqual([call[0] for call in calls], ["products", "services"])
        self.assertEqual(result["status"], "success")
        self.assertEqual(len(result["actions"]), 2)
        self.assertTrue(all(action["success"] for action in result["actions"]))
        self.assertEqual(
            set(result["actions"][0]),
            {
                "action_id",
                "action_type",
                "success",
                "data",
                "error_code",
                "error_message",
                "duration_ms",
            },
        )
        self.assertEqual(plan["actions"][0]["status"], "succeeded")
        self.assertEqual(plan["actions"][1]["status"], "succeeded")

    def test_unallowlisted_action_is_rejected_without_tool_call(self):
        action = self._action(
            action_type="cancel_order",
            tool_name="cancel_order",
        )
        plan = self._plan([action])
        with patch.object(executor_module, "search_catalog") as search:
            result = Executor().execute(plan)

        search.assert_not_called()
        self.assertEqual(result["actions"][0]["error_code"], "ACTION_NOT_ALLOWED")
        self.assertEqual(action["status"], "rejected")

    def test_order_cancellation_remains_policy_only(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "ORDER.CANCEL",
                "confidence": 0.9,
                "entities": {"order_id": "123"},
                "secondary_intents": [],
            },
            "hủy đơn 123",
            customer_id="42",
        )

        self.assertEqual(plan["actions"], [])
        self.assertEqual(plan["action"], "reply_template")
        self.assertEqual(plan["response_mode"], "cancel_policy")

    def test_missing_required_arguments_are_clarified_or_rejected(self):
        order_plan = self.orchestrator.orchestrate(
            {
                "intent": "ORDER.TRACK",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [],
            },
            "tra cứu đơn hàng",
            customer_id="42",
        )
        self.assertTrue(order_plan["requires_clarification"])
        self.assertEqual(order_plan["actions"], [])

        action = self._action(arguments={"query": " ", "entities": {}})
        result = Executor().execute(self._plan([action]))
        self.assertEqual(result["actions"][0]["error_code"], "INVALID_ARGUMENTS")

    def test_low_confidence_allows_valid_read_action(self):
        low_confidence_plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": MIN_LLM_CONFIDENCE - 0.01,
                "entities": {},
                "secondary_intents": [],
            },
            "tìm serum",
        )
        self.assertFalse(low_confidence_plan["requires_clarification"])
        self.assertEqual(low_confidence_plan["actions"][0]["action_type"], "search_products")

        injected_plan = self._plan([self._action()], confidence=MIN_LLM_CONFIDENCE - 0.01)
        with patch.object(executor_module, "search_catalog", return_value={"items": []}) as search:
            result = Executor().execute(injected_plan)
        search.assert_called_once()
        self.assertTrue(result["actions"][0]["success"])

    def test_one_action_failure_preserves_successful_action_result(self):
        plan = self._plan(
            [
                self._action(),
                self._action(
                    action_id="action-2",
                    action_type="search_services",
                    source_intent="CLINIC.SERVICE",
                    tool_name="search_services",
                    arguments={"query": "dịch vụ soi da", "entities": {}},
                    required=False,
                ),
            ],
            secondary_intents=["CLINIC.SERVICE"],
        )
        with patch.object(
            executor_module,
            "search_catalog",
            side_effect=requests.Timeout("mock timeout"),
        ), patch.object(
            executor_module,
            "search_services",
            return_value=[{"servicename": "Soi da"}],
        ):
            result = Executor().execute(plan)

        self.assertEqual(result["status"], "partial_success")
        self.assertFalse(result["actions"][0]["success"])
        self.assertTrue(result["actions"][1]["success"])
        self.assertEqual(result["actions"][1]["data"], [{"servicename": "Soi da"}])

    def test_identical_tool_and_arguments_are_called_only_once(self):
        first = self._action()
        duplicate = self._action(
            action_id="action-2",
            required=False,
        )
        plan = self._plan(
            [first, duplicate],
            secondary_intents=["PRODUCT.SEARCH"],
        )
        with patch.object(
            executor_module,
            "search_catalog",
            return_value={"items": [{"name": "Serum X"}], "product_type": None, "attributes": []},
        ) as search:
            result = Executor().execute(plan)

        search.assert_called_once()
        self.assertEqual(len(result["actions"]), 1)
        self.assertEqual(duplicate["status"], "skipped_duplicate")

    def test_action_count_is_capped_at_two(self):
        plan = self._plan(
            [
                self._action("action-1"),
                self._action("action-2"),
                self._action("action-3"),
            ],
            secondary_intents=["CLINIC.SERVICE"],
        )
        with patch.object(executor_module, "search_catalog") as products, patch.object(
            executor_module, "search_services"
        ) as services:
            result = Executor().execute(plan)

        products.assert_not_called()
        services.assert_not_called()
        self.assertEqual(result["status"], "error")
        self.assertTrue(
            all(item["error_code"] == "ACTION_LIMIT_EXCEEDED" for item in result["actions"])
        )

        orchestrated = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [
                    "CLINIC.SERVICE",
                    "CLINIC.SERVICE",
                    "PRODUCT.RECOMMEND",
                ],
            },
            "tìm serum và dịch vụ soi da",
        )
        self.assertLessEqual(len(orchestrated["actions"]), MAX_ACTIONS_PER_REQUEST)

    def test_order_lookup_requires_bearer_and_never_accepts_client_user_id(self):
        plan = self._plan(
            [
                self._action(
                    action_type="get_order",
                    source_intent="ORDER.TRACK",
                    tool_name="get_order",
                    arguments={"order_id": "123"},
                )
            ],
            primary_intent="ORDER.TRACK",
        )
        with patch.object(executor_module, "get_order") as get_order:
            unauthenticated = Executor().execute(plan)
        get_order.assert_not_called()
        self.assertEqual(unauthenticated["actions"][0]["error_code"], "AUTH_REQUIRED")

        plan = self._plan(
            [
                self._action(
                    action_type="get_order",
                    source_intent="ORDER.TRACK",
                    tool_name="get_order",
                    arguments={"order_id": "123"},
                )
            ],
            primary_intent="ORDER.TRACK",
        )
        with patch.object(
            executor_module,
            "get_order",
            return_value={"success": True, "order": {"id": "123"}},
        ) as get_order:
            result = Executor().execute(plan, authorization="Bearer verified-token")
        get_order.assert_called_once_with("123", authorization="Bearer verified-token")
        self.assertEqual(result["status"], "success")
        self.assertEqual(set(plan["actions"][0]["arguments"]), {"order_id"})

        invalid_plan = self._plan(
            [
                self._action(
                    action_type="get_order",
                    source_intent="ORDER.TRACK",
                    tool_name="get_order",
                    arguments={"order_id": "123", "user_id": "42"},
                )
            ],
            primary_intent="ORDER.TRACK",
        )
        with patch.object(executor_module, "get_order") as get_order:
            rejected = Executor().execute(invalid_plan, authorization="Bearer verified-token")
        get_order.assert_not_called()
        self.assertEqual(rejected["actions"][0]["error_code"], "INVALID_ARGUMENTS")

    def test_unknown_intent_does_not_create_or_execute_tool(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "UNKNOWN",
                "confidence": 0.0,
                "entities": {},
                "secondary_intents": ["DELETE.ORDER"],
            },
            "không rõ",
        )
        with patch.object(executor_module, "search_catalog") as products, patch.object(
            executor_module, "get_order"
        ) as orders:
            result = Executor().execute(plan)

        products.assert_not_called()
        orders.assert_not_called()
        self.assertEqual(plan["actions"], [])
        self.assertFalse(plan["requires_clarification"])
        self.assertEqual(plan["response_mode"], "conversation")
        self.assertEqual(result["status"], "success")

    def test_response_generator_reports_partial_results_without_llm_facts(self):
        result = {
            "status": "partial_success",
            "actions": [
                {
                    "action_id": "action-1",
                    "action_type": "search_products",
                    "success": True,
                    "data": {
                        "items": [{"name": "Serum X", "price": 125000}],
                        "product_type": "serum",
                        "attributes": [],
                    },
                    "error_code": None,
                    "error_message": None,
                    "duration_ms": 1,
                },
                {
                    "action_id": "action-2",
                    "action_type": "search_services",
                    "success": False,
                    "data": None,
                    "error_code": "BACKEND_UNAVAILABLE",
                    "error_message": "service backend unavailable",
                    "duration_ms": 1,
                },
            ],
        }
        with patch(
            "agents.response_generator.call_llm_with_fallback",
            new_callable=AsyncMock,
        ) as llm:
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="PRODUCT.SEARCH",
                    plan={"response_mode": "catalog"},
                    execution_result=result,
                    message="tìm serum và dịch vụ soi da",
                    history=[],
                )
            )

        llm.assert_not_awaited()
        self.assertIn("Serum X", reply)
        self.assertIn("125.000 VNĐ", reply)
        self.assertIn("chưa thể tải dịch vụ", reply)

    def test_response_generator_preserves_secondary_results_after_product_detail(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.DETAIL",
                plan={
                    "response_mode": "product_detail",
                    "tool_args": {},
                },
                execution_result={
                    "status": "success",
                    "actions": [
                        {
                            "action_type": "get_product_detail",
                            "success": True,
                            "data": {
                                "product": {
                                    "name": "Verified Cream",
                                    "brandname": "HOOGI",
                                    "price": 210000,
                                }
                            },
                        },
                        {
                            "action_type": "search_services",
                            "success": True,
                            "data": [{"servicename": "Da consultation"}],
                        },
                    ],
                },
                message="Chi tiết kem này và dịch vụ soi da",
                history=[],
            )
        )

        self.assertIn("Verified Cream", reply)
        self.assertIn("Da consultation", reply)

    def test_order_response_does_not_invent_status_or_total(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="ORDER.TRACK",
                plan={
                    "response_mode": "order_tracking",
                    "tool_args": {"order_id": "123"},
                },
                execution_result={
                    "status": "success",
                    "actions": [
                        {
                            "action_id": "action-1",
                            "action_type": "get_order",
                            "success": True,
                            "data": {"success": True, "order": {"id": "123"}},
                            "error_code": None,
                            "error_message": None,
                            "duration_ms": 1,
                        }
                    ],
                },
                message="tra cứu đơn 123",
                history=[],
            )
        )

        self.assertIn("#123", reply)
        self.assertNotIn("Đang xử lý", reply)
        self.assertNotIn("Tổng tiền", reply)
        self.assertNotIn("0 VNĐ", reply)

    def test_faq_uses_intent_language_template_without_llm(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "FAQ.SHIPPING",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [],
            },
            "How long does delivery take?",
        )
        execution = Executor().execute(plan)

        with patch.object(
            response_generator_module,
            "get_template_response",
            new_callable=AsyncMock,
            return_value="Verified shipping answer.",
        ) as template_lookup, patch.object(
            response_generator_module,
            "call_llm_with_fallback",
            new_callable=AsyncMock,
        ) as llm:
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="FAQ.SHIPPING",
                    plan=plan,
                    execution_result=execution,
                    message="How long does delivery take?",
                    history=[],
                    language_code="en",
                )
            )

        self.assertEqual(plan["action"], "reply_template")
        template_lookup.assert_awaited_once_with("FAQ.SHIPPING", "en")
        llm.assert_not_awaited()
        self.assertEqual(reply, "Verified shipping answer.")

    def test_missing_faq_template_uses_localized_safe_fallback(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "FAQ.PAYMENT",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [],
            },
            "Can I pay by card?",
        )
        execution = Executor().execute(plan)

        with patch.object(
            response_generator_module,
            "get_template_response",
            new_callable=AsyncMock,
            return_value=None,
        ):
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="FAQ.PAYMENT",
                    plan=plan,
                    execution_result=execution,
                    message="Can I pay by card?",
                    history=[],
                    language_code="en",
                )
            )

        self.assertIn("don't have a verified HOOGI answer", reply)
        self.assertNotIn("card", reply.lower())

    def test_secondary_faq_template_does_not_replace_product_result(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": ["FAQ.PAYMENT"],
            },
            "Find sunscreen and tell me about payment methods.",
        )
        with patch.object(
            executor_module,
            "search_catalog",
            return_value={
                "items": [{"name": "Verified Sunscreen", "price": 180000}],
                "product_type": None,
                "attributes": [],
            },
        ):
            execution = Executor().execute(plan)

        with patch.object(
            response_generator_module,
            "get_template_response",
            new_callable=AsyncMock,
            return_value="Verified payment template.",
        ), patch.object(
            response_generator_module,
            "call_llm_with_fallback",
            new_callable=AsyncMock,
        ) as llm:
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="PRODUCT.SEARCH",
                    plan=plan,
                    execution_result=execution,
                    message="Find sunscreen and tell me about payment methods.",
                    history=[],
                )
            )

        llm.assert_not_awaited()
        self.assertIn("Verified Sunscreen", reply)
        self.assertIn("Verified payment template.", reply)

    def test_missing_secondary_recommendation_arguments_are_asked_after_valid_action(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": ["PRODUCT.RECOMMEND"],
            },
            "Find serum and recommend something for my skin.",
        )
        self.assertEqual(len(plan["actions"]), 1)
        self.assertEqual(plan["actions"][0]["action_type"], "search_products")
        self.assertFalse(plan["requires_clarification"])
        self.assertTrue(plan["deferred_clarifications"])

        with patch.object(
            executor_module,
            "search_catalog",
            return_value={
                "items": [{"name": "Serum X", "price": 125000}],
                "product_type": "serum",
                "attributes": [],
            },
        ):
            execution = Executor().execute(plan)

        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan=plan,
                execution_result=execution,
                message="Find serum and recommend something for my skin.",
                history=[],
            )
        )
        self.assertIn("Serum X", reply)
        self.assertIn("Bạn muốn được gợi ý", reply)

    def test_skincare_action_failure_does_not_call_llm(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "SKINCARE.ADVICE",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [],
            },
            "What should I use for acne?",
        )
        self.assertEqual(plan["actions"][0]["action_type"], "search_skincare_knowledge")
        self.assertEqual(plan["response_mode"], "skincare_knowledge")
        with patch.object(
            executor_module,
            "search_skincare",
            side_effect=executor_module.QdrantConfigurationError("not configured"),
        ):
            execution = Executor().execute(plan)
        generator = ResponseGenerator()

        with patch.object(
            generator,
            "_generate_conversation",
            new_callable=AsyncMock,
        ) as conversation, patch.object(
            response_generator_module,
            "call_llm_with_fallback",
            new_callable=AsyncMock,
        ) as llm:
            reply, _ = asyncio.run(
                generator.generate(
                    intent="SKINCARE.ADVICE",
                    plan=plan,
                    execution_result=execution,
                    message="What should I use for acne?",
                    history=[],
                    language_code="en",
                )
            )

        conversation.assert_not_awaited()
        llm.assert_awaited_once()
        self.assertIn("verified skincare material", reply)
        self.assertIn("a gentle cleanser", reply)

    def test_unknown_local_reply_template_uses_safe_fallback(self):
        reply = response_generator_module._render_template("missing_template")
        self.assertIn("chưa có thông tin HOOGI đã xác minh", reply)


if __name__ == "__main__":
    unittest.main()
