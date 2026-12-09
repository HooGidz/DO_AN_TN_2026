import asyncio
import json
import os
import secrets
import unittest
from types import SimpleNamespace
from unittest.mock import ANY, AsyncMock, Mock, patch

import requests

from agents import executor as executor_module
from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier, extract_entities
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator, call_llm_with_fallback
from memory.chat_history import chat_memory
import main as main_module
from tools import backend_client as backend_client_module


class AgentLogicTests(unittest.TestCase):
    def test_input_processor_normalizes_text_and_returns_context(self):
        processed = InputProcessor().process(
            "agent-logic-input",
            "  HELLO!!!  Could you recommend a sunscreen? 😃 ",
            customer_id="customer-1",
        )

        self.assertEqual(processed.raw_message, "  HELLO!!!  Could you recommend a sunscreen? 😃 ")
        self.assertEqual(processed.message, "hello!!! could you recommend a sunscreen?")
        self.assertEqual(processed.language, "en")
        self.assertEqual(processed.customer_id, "customer-1")
        self.assertIsInstance(processed.history, list)
        chat_memory.add_message(processed.session_id, "user", processed.message)
        self.assertEqual(processed.history, [])
        self.assertEqual(
            InputProcessor().process("agent-logic-vi", "Chào bạn, tìm kem chống nắng").language,
            "vi",
        )
        self.assertEqual(
            set(processed.to_dict()),
            {
                "session_id",
                "original_message",
                "normalized_message",
                "raw_message",
                "message",
                "language",
                "customer_id",
                "history",
                "context",
            },
        )

    def test_intent_fallback_returns_intent_confidence_and_entities(self):
        payload = {
            "intent": "PRODUCT.RECOMMEND",
            "confidence": 0.8,
        }
        completion = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content=json.dumps(payload))
                )
            ]
        )
        close_client = Mock()
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(create=lambda **kwargs: completion)
            ),
            close=close_client,
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.intent_classifier.Groq", return_value=client
        ):
            result = asyncio.run(
                IntentClassifier().run(
                    {"message": "My face gets irritated often", "language": "en"}
                )
            )

        self.assertEqual(
            result.to_dict(),
            {
                "intent": "PRODUCT.RECOMMEND",
                "confidence": 0.8,
                "entities": {},
                "secondary_intents": [],
            },
        )
        close_client.assert_called_once()

    def test_orchestrator_enforces_auth_and_clarifies_missing_order_id(self):
        orchestrator = Orchestrator()
        unauthenticated = orchestrator.orchestrate(
            {"intent": "ORDER.TRACK", "entities": {}}, "check my order"
        )
        self.assertEqual(unauthenticated["response_mode"], "require_auth")

        clarification = orchestrator.orchestrate(
            {"intent": "ORDER.TRACK", "entities": {}},
            "check my order",
            customer_id="customer-1",
        )
        self.assertTrue(clarification["requires_clarification"])
        self.assertEqual(clarification["action"], "llm_fallback")

        clarification_with_context = orchestrator.orchestrate(
            {"intent": "ORDER.TRACK", "entities": {}},
            "tra cứu đơn hàng của tôi",
            customer_id="customer-1",
        )
        self.assertTrue(clarification_with_context["requires_clarification"])

        invalid_id = orchestrator.orchestrate(
            {"intent": "ORDER.TRACK", "entities": {"order_id": "../../admin"}},
            "check my order",
            customer_id="customer-1",
        )
        self.assertTrue(invalid_id["requires_clarification"])

        extracted = extract_entities("Tra cứu mã đơn hàng là 123456")
        self.assertEqual(extracted["order_id"], "123456")

        short_order_id_message = "tra cứu đơn hàng mã là 8"
        short_intent = asyncio.run(
            IntentClassifier().run(
                {"message": short_order_id_message, "language": "vi"}
            )
        )
        self.assertEqual(short_intent.intent, "ORDER.TRACK")
        self.assertEqual(short_intent.entities["order_id"], "8")
        short_order_plan = orchestrator.orchestrate(
            short_intent.to_dict(),
            short_order_id_message,
            customer_id="customer-1",
        )
        self.assertEqual(short_order_plan["action"], "get_order")
        self.assertEqual(short_order_plan["tool_args"]["order_id"], "8")

        cancellation = orchestrator.orchestrate(
            {"intent": "ORDER.CANCEL", "entities": {"order_id": "ORD-1234"}},
            "cancel my order",
            customer_id="customer-1",
        )
        self.assertEqual(cancellation["response_mode"], "cancel_policy")
        self.assertEqual(cancellation["tool_args"]["order_id"], "ORD-1234")

    def test_backend_request_retries_timeout_and_connection_errors(self):
        response = SimpleNamespace(status_code=200)
        with patch.object(
            backend_client_module.requests,
            "get",
            side_effect=[requests.Timeout("slow"), requests.ConnectionError("offline"), response],
        ) as get, patch.object(backend_client_module.time, "sleep") as sleep:
            result = backend_client_module._request_with_retry("http://backend.test")

        self.assertIs(result, response)
        self.assertEqual(get.call_count, 3)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [1, 2])

    def test_backend_request_stops_after_three_retries(self):
        with patch.object(
            backend_client_module.requests,
            "get",
            side_effect=requests.Timeout("still offline"),
        ) as get, patch.object(backend_client_module.time, "sleep") as sleep:
            with self.assertRaises(requests.Timeout):
                backend_client_module._request_with_retry(
                    "http://backend.test",
                    max_retries=5,
                )

        self.assertEqual(get.call_count, 4)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [1, 2, 4])

    def test_executor_returns_json_error_after_backend_retries_fail(self):
        plan = {
            "primary_intent": "PRODUCT.SEARCH",
            "confidence": 0.9,
            "secondary_intents": [],
            "actions": [
                {
                    "action_id": "action-1",
                    "action_type": "search_products",
                    "source_intent": "PRODUCT.SEARCH",
                    "tool_name": "search_catalog",
                    "arguments": {"query": "sunscreen", "entities": {}},
                    "required": True,
                    "status": "pending",
                }
            ],
        }
        with patch.object(
            executor_module,
            "search_catalog",
            side_effect=requests.Timeout("backend timed out"),
        ):
            result = executor_module.Executor().execute(plan)

        self.assertEqual(result["status"], "error")
        self.assertIsNone(result["data"])
        self.assertEqual(result["type"], "products")

    def test_executor_returns_backend_result_as_json_data(self):
        backend_result = {
            "items": [{"name": "Sunscreen"}],
            "product_type": "kem chống nắng",
            "attributes": ["da dầu"],
        }
        with patch.object(executor_module, "search_catalog", return_value=backend_result):
            result = executor_module.Executor().execute(
                {
                    "primary_intent": "PRODUCT.SEARCH",
                    "confidence": 0.9,
                    "secondary_intents": [],
                    "actions": [
                        {
                            "action_id": "action-1",
                            "action_type": "search_products",
                            "source_intent": "PRODUCT.SEARCH",
                            "tool_name": "search_catalog",
                            "arguments": {"query": "sunscreen", "entities": {}},
                            "required": True,
                            "status": "pending",
                        }
                    ],
                }
            )

        self.assertEqual(result["data"], backend_result["items"])
        self.assertEqual(json.loads(json.dumps(result))["status"], "success")

    def test_sunscreen_queries_keep_product_type_and_oily_skin_filter(self):
        products = [
            {"name": "Kem Chống Nắng Cho Da Khô", "skintype": "Da khô"},
            {
                "name": "Kem Chống Nắng Kiềm Dầu",
                "skintype": "Da thường/Mọi loại da",
            },
            {
                "name": "Sữa Chống Nắng Anessa",
                "skintype": "Da dầu/Hỗn hợp dầu",
            },
            {
                "name": "Phấn Nước Aperire Chống Nắng",
                "skintype": "Da dầu/Hỗn hợp dầu",
            },
        ]
        queries = [
            "kem chống nắng cho da dầu",
            "da dầu nên dùng kem chống nắng nào",
        ]

        for query in queries:
            with self.subTest(query=query):
                self.assertEqual(
                    backend_client_module.parse_product_query(query),
                    ("kem chống nắng", ["da dầu"]),
                )
                with patch.object(
                    backend_client_module,
                    "_search_resource",
                    return_value=products,
                ):
                    result = backend_client_module.search_catalog(query)

                self.assertEqual(result["product_type"], "kem chống nắng")
                self.assertEqual(result["attributes"], ["da dầu"])
                self.assertEqual(
                    result["items"][0]["name"],
                    "Sữa Chống Nắng Anessa",
                )
                self.assertEqual(len(result["items"]), 3)

    def test_response_keeps_product_names_when_groq_only_gives_advice(self):
        products = [
            {"name": "Kem Chống Nắng Kiềm Dầu"},
            {"name": "Kem Chống Nắng Cho Da Dầu"},
        ]
        with patch(
            "agents.response_generator.call_llm_with_fallback",
            new_callable=AsyncMock,
            side_effect=[
                "Da dầu nên chọn sản phẩm chống nắng có kết cấu mỏng nhẹ.",
                "Tìm sản phẩm, Xem chi tiết",
            ],
        ):
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="PRODUCT.SEARCH",
                    plan={"response_mode": "catalog"},
                    execution_result={
                        "status": "success",
                        "data": products,
                        "product_type": "kem chống nắng",
                        "attributes": ["da dầu"],
                    },
                    message="kem chống nắng cho da dầu",
                    history=[],
                )
            )

        self.assertIn("Kem Chống Nắng Kiềm Dầu", reply)
        self.assertIn("Kem Chống Nắng Cho Da Dầu", reply)
        self.assertIn("- ", reply)

    def test_catalog_response_uses_found_products_when_groq_is_unavailable(self):
        products = [
            {"name": "Kem Chống Nắng Kiềm Dầu"},
            {"name": "Kem Chống Nắng Cho Da Dầu"},
        ]
        with patch(
            "agents.response_generator.call_llm_with_fallback",
            new_callable=AsyncMock,
            return_value="",
        ):
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="PRODUCT.SEARCH",
                    plan={"response_mode": "catalog"},
                    execution_result={
                        "status": "success",
                        "data": products,
                        "product_type": "kem chống nắng",
                        "attributes": ["da dầu"],
                    },
                    message="tìm kem chống nắng cho da dầu",
                    history=[],
                )
            )

        self.assertIn("Kem Chống Nắng Kiềm Dầu", reply)
        self.assertIn("Kem Chống Nắng Cho Da Dầu", reply)
        self.assertNotIn("đang bận xử lý", reply)

    def test_llm_failure_returns_empty_for_local_fallback(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            reply = asyncio.run(call_llm_with_fallback("system", "hello"))

        self.assertEqual(reply, "")

    def test_order_request_uses_authenticated_backend_route(self):
        response_data = {"success": True, "order": {"id": "8"}}
        response = SimpleNamespace(status_code=200, json=lambda: response_data)
        with patch.object(
            backend_client_module,
            "_request_with_retry",
            return_value=response,
        ) as request:
            result = backend_client_module.get_order("8", "Bearer user-token")

        request.assert_called_once_with(
            f"{backend_client_module.BACKEND_URL}/api/orders/8",
            headers={"Authorization": "Bearer user-token"},
        )
        self.assertEqual(result, response_data)

    def test_executor_maps_backend_auth_failure_to_unauthorized(self):
        error = requests.HTTPError(
            "unauthorized",
            response=SimpleNamespace(status_code=401),
        )
        with patch.object(executor_module, "get_order", side_effect=error):
            result = executor_module.Executor().execute(
                {
                    "primary_intent": "ORDER.TRACK",
                    "confidence": 0.9,
                    "secondary_intents": [],
                    "actions": [
                        {
                            "action_id": "action-1",
                            "action_type": "get_order",
                            "source_intent": "ORDER.TRACK",
                            "tool_name": "get_order",
                            "arguments": {"order_id": "8"},
                            "required": True,
                            "status": "pending",
                        }
                    ],
                },
                authorization="Bearer expired-token",
            )

        self.assertEqual(result["status"], "unauthorized")

    def test_response_generator_renders_order_data_with_template(self):
        reply, quick_replies = asyncio.run(
            ResponseGenerator().generate(
                intent="ORDER.TRACK",
                plan={"response_mode": "order_tracking"},
                execution_result={
                    "status": "success",
                    "data": {
                        "success": True,
                        "order": {
                            "id": "ORD-1234",
                            "statusText": "Đang giao",
                            "totalamount": 125000,
                        },
                    },
                },
                message="tra cứu đơn hàng",
                history=[],
            )
        )

        self.assertIn("ORD-1234", reply)
        self.assertIn("125,000 VNĐ", reply)
        self.assertTrue(quick_replies)

    def test_chat_endpoint_runs_the_pipeline_in_order(self):
        raw_message = "  Xin chào shop  "
        internal_secret = secrets.token_urlsafe(32)
        processed_inputs = []
        original_process = main_module.input_processor.process

        def process_and_capture(*args, **kwargs):
            processed = original_process(*args, **kwargs)
            processed_inputs.append(processed)
            return processed

        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": internal_secret},
        ), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            return_value={"conversation_history": []},
        ) as get_context, patch.object(
            main_module,
            "append_conversation_history",
            new_callable=AsyncMock,
        ) as append_history, patch.object(
            main_module.input_processor,
            "process",
            side_effect=process_and_capture,
        ), patch.object(
            main_module.orchestrator,
            "orchestrate",
            wraps=main_module.orchestrator.orchestrate,
        ) as orchestrate, patch.object(
            main_module.executor,
            "execute",
            return_value={"status": "success", "data": None},
        ) as execute, patch.object(
            main_module.response_generator,
            "generate",
            new_callable=AsyncMock,
            return_value=("Xin chào!", ["Tư vấn da"]),
        ) as generate:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        sessionId="agent-logic-main",
                        message=raw_message,
                    ),
                    authorization="Bearer test-token",
                    internal_secret=internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response["success"], True)
        self.assertEqual(
            set(response),
            {"success", "reply", "intent", "quick_replies"},
        )
        self.assertEqual(processed_inputs[0].raw_message, raw_message)
        self.assertEqual(processed_inputs[0].message, "xin chào shop")
        self.assertEqual(
            processed_inputs[0].session_id,
            "account:42:session:agent-logic-main",
        )
        self.assertEqual(
            orchestrate.call_args.kwargs["context"],
            processed_inputs[0].context,
        )
        self.assertEqual(execute.call_args.args[1], "Bearer test-token")
        generate.assert_awaited_once()
        get_context.assert_awaited_once_with(
            "account:42:session:agent-logic-main",
            "42",
        )
        self.assertEqual(processed_inputs[0].history, [])
        append_history.assert_awaited_once_with(
            "account:42:session:agent-logic-main",
            "42",
            "Xin chào shop",
            "Xin chào!",
            ANY,
        )


if __name__ == "__main__":
    unittest.main()
