import asyncio
import json
import os
import secrets
import unittest
from types import SimpleNamespace
from unittest.mock import ANY, AsyncMock, Mock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"

import main as main_module


class ChatAuthenticationTests(unittest.TestCase):
    def setUp(self):
        self.internal_secret = secrets.token_urlsafe(32)
        self.secret_patch = patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": self.internal_secret},
        )
        self.secret_patch.start()
        self.addCleanup(self.secret_patch.stop)

    @staticmethod
    def response_body(response):
        return json.loads(response.body.decode("utf-8"))

    def assert_pipeline_not_called(self, patches):
        for mocked in patches:
            mocked.assert_not_called()

    def test_missing_internal_secret_blocks_all_chat_processing(self):
        messages = [
            "Xin chào.",
            "Tìm sản phẩm trị mụn.",
            "Tư vấn chăm sóc da.",
            "Theo dõi đơn hàng.",
        ]
        with patch.object(main_module.input_processor, "process") as process, patch.object(
            main_module.intent_classifier, "run", new_callable=AsyncMock
        ) as classify, patch.object(
            main_module.orchestrator, "orchestrate"
        ) as orchestrate, patch.object(
            main_module.executor, "execute"
        ) as execute, patch.object(
            main_module.response_generator, "generate", new_callable=AsyncMock
        ) as generate, patch.object(
            main_module, "get_or_create_context", new_callable=AsyncMock
        ) as get_context, patch.object(
            main_module, "append_conversation_history", new_callable=AsyncMock
        ) as append_history:
            for message in messages:
                with self.subTest(message=message):
                    response = asyncio.run(
                        main_module.chat_endpoint(
                            main_module.ChatRequest(
                                session_id="untrusted-session",
                                message=message,
                                customer_id=999,
                                user_id=998,
                            ),
                            authorization="Bearer invalid",
                            internal_secret=None,
                            verified_user_id=None,
                        )
                    )

                    self.assertEqual(response.status_code, 401)
                    body = self.response_body(response)
                    self.assertEqual(
                        set(body),
                        {"success", "reply", "intent", "quick_replies"},
                    )
                    self.assertEqual(body["intent"], "AUTH.REQUIRED")

            self.assert_pipeline_not_called(
                [
                    process,
                    classify,
                    orchestrate,
                    execute,
                    generate,
                    get_context,
                    append_history,
                ]
            )

    def test_wrong_internal_secret_is_rejected(self):
        with patch.object(main_module.input_processor, "process") as process:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session",
                        message="Tìm sản phẩm",
                    ),
                    internal_secret=secrets.token_urlsafe(32),
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.response_body(response)["intent"], "AUTH.REQUIRED")
        process.assert_not_called()

    def test_empty_internal_secret_header_is_rejected(self):
        response = asyncio.run(
            main_module.chat_endpoint(
                main_module.ChatRequest(
                    session_id="session",
                    message="Xin chào",
                ),
                internal_secret="",
                verified_user_id="42",
            )
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.response_body(response)["intent"], "AUTH.REQUIRED")

    def test_missing_secret_configuration_is_rejected(self):
        with patch.dict(os.environ, {"CHATBOT_INTERNAL_SECRET": ""}), patch.object(
            main_module.input_processor, "process"
        ) as process:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 401)
        process.assert_not_called()

    def test_missing_or_invalid_verified_user_id_is_rejected(self):
        for user_id in (None, "0", "7_3", "invalid"):
            with self.subTest(user_id=user_id), patch.object(
                main_module.input_processor, "process"
            ) as process:
                response = asyncio.run(
                    main_module.chat_endpoint(
                        main_module.ChatRequest(
                            session_id="session",
                            message="Xin chào",
                        ),
                        internal_secret=self.internal_secret,
                        verified_user_id=user_id,
                    )
                )

                self.assertEqual(response.status_code, 401)
                process.assert_not_called()

    def test_verified_identity_overrides_body_ids_and_preserves_response_contract(self):
        processed = SimpleNamespace(
            session_id="account:42:session:browser-session",
            message="xin chào",
            history=[],
            context={},
        )
        intent_result = SimpleNamespace(
            intent="GREETING",
            to_dict=lambda: {
                "intent": "GREETING",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": [],
            },
        )
        plan = {"intent": "GREETING", "action": "llm_fallback"}
        stored_history = [
            {"role": "assistant", "content": "Chào bạn!"},
        ]

        with patch.object(
            main_module.input_processor,
            "process",
            return_value=processed,
        ) as process, patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            return_value={"conversation_history": stored_history},
        ) as get_context, patch.object(
            main_module,
            "append_conversation_history",
            new_callable=AsyncMock,
        ) as append_history, patch.object(
            main_module.intent_classifier,
            "run",
            new_callable=AsyncMock,
            return_value=intent_result,
        ), patch.object(
            main_module.orchestrator,
            "orchestrate",
            return_value=plan,
        ) as orchestrate, patch.object(
            main_module.executor, "execute", return_value={"status": "success"}
        ), patch.object(
            main_module.response_generator,
            "generate",
            new_callable=AsyncMock,
            return_value=("Xin chào!", ["Tìm sản phẩm"]),
        ):
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="browser-session",
                        message="Xin chào",
                        customer_id=999,
                        user_id=998,
                    ),
                    authorization="Bearer validated-by-express",
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(
            set(response),
            {"success", "reply", "intent", "quick_replies"},
        )
        self.assertTrue(response["success"])
        process.assert_called_once_with(
            session_id="account:42:session:browser-session",
            message="Xin chào",
            customer_id="42",
            history=stored_history,
        )
        get_context.assert_awaited_once_with(
            "account:42:session:browser-session",
            "42",
        )
        append_history.assert_awaited_once_with(
            "account:42:session:browser-session",
            "42",
            "Xin chào",
            "Xin chào!",
            ANY,
        )
        self.assertEqual(orchestrate.call_args.kwargs["customer_id"], "42")

    def test_account_scopes_identical_client_session_ids(self):
        self.assertNotEqual(
            main_module._canonical_session_id("42", "session-shared"),
            main_module._canonical_session_id("43", "session-shared"),
        )

    def test_fastapi_shutdown_closes_database_pool(self):
        async def run_lifespan():
            async with main_module.lifespan(main_module.app):
                pass

        with patch.object(
            main_module,
            "close_db_pool",
            new_callable=AsyncMock,
        ) as close_pool, patch.object(
            main_module,
            "close_qdrant_client",
        ) as close_qdrant:
            asyncio.run(run_lifespan())

        close_pool.assert_awaited_once()
        close_qdrant.assert_called_once()

    def test_default_session_is_rejected_before_database_access(self):
        with patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
        ) as get_context:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="default_session",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.response_body(response)["intent"], "INPUT.INVALID")
        get_context.assert_not_awaited()

    def test_malformed_session_ids_are_rejected_before_database_access(self):
        invalid_session_ids = [
            "x" * (main_module.MAX_CLIENT_SESSION_ID_LENGTH + 1),
            "session\u0000suffix",
        ]
        for session_id in invalid_session_ids:
            with self.subTest(session_id_length=len(session_id)), patch.object(
                main_module,
                "get_or_create_context",
                new_callable=AsyncMock,
            ) as get_context:
                response = asyncio.run(
                    main_module.chat_endpoint(
                        main_module.ChatRequest(
                            session_id=session_id,
                            message="Xin chào",
                        ),
                        internal_secret=self.internal_secret,
                        verified_user_id="42",
                    )
                )

                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    self.response_body(response)["intent"],
                    "INPUT.INVALID",
                )
                get_context.assert_not_awaited()

    def test_database_failure_returns_503_without_running_agents(self):
        with patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            side_effect=main_module.DatabaseUnavailableError("unavailable"),
        ), patch.object(
            main_module.intent_classifier, "run", new_callable=AsyncMock
        ) as classify:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session-db-down",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.response_body(response)["intent"], "SERVICE.UNAVAILABLE")
        classify.assert_not_awaited()

    def test_session_ownership_conflict_does_not_run_agents_or_return_history(self):
        private_history = "private conversation"
        with patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            side_effect=main_module.ContextOwnershipError(private_history),
        ), patch.object(
            main_module.input_processor, "process"
        ) as process:
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session-owned-by-someone-else",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 404)
        body = self.response_body(response)
        self.assertEqual(body["intent"], "SESSION.UNAVAILABLE")
        self.assertNotIn(private_history, body["reply"])
        process.assert_not_called()

    def test_failed_history_write_does_not_return_success(self):
        processed = SimpleNamespace(
            session_id="account:42:session:session-write-failure",
            message="xin chào",
            history=[],
            context={},
        )
        intent_result = SimpleNamespace(
            intent="GREETING",
            to_dict=lambda: {"intent": "GREETING", "entities": {}},
        )
        with patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            return_value={"conversation_history": []},
        ), patch.object(
            main_module.input_processor, "process", return_value=processed
        ), patch.object(
            main_module.intent_classifier,
            "run",
            new_callable=AsyncMock,
            return_value=intent_result,
        ), patch.object(
            main_module.orchestrator, "orchestrate", return_value={}
        ), patch.object(
            main_module.executor, "execute", return_value={}
        ), patch.object(
            main_module.response_generator,
            "generate",
            new_callable=AsyncMock,
            return_value=("Xin chào!", []),
        ), patch.object(
            main_module,
            "append_conversation_history",
            new_callable=AsyncMock,
            side_effect=main_module.DatabaseUnavailableError("write failed"),
        ):
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session-write-failure",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 503)
        body = self.response_body(response)
        self.assertFalse(body["success"])
        self.assertEqual(body["intent"], "SERVICE.UNAVAILABLE")

    def test_invalid_stored_history_returns_safe_error(self):
        private_detail = "PRIVATE_DATABASE_DETAIL"
        with patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            side_effect=main_module.InvalidConversationHistoryError(private_detail),
        ):
            response = asyncio.run(
                main_module.chat_endpoint(
                    main_module.ChatRequest(
                        session_id="session-invalid-history",
                        message="Xin chào",
                    ),
                    internal_secret=self.internal_secret,
                    verified_user_id="42",
                )
            )

        self.assertEqual(response.status_code, 500)
        body = self.response_body(response)
        self.assertEqual(body["intent"], "HISTORY.INVALID")
        self.assertNotIn(private_detail, body["reply"])

    def test_lifespan_closes_pool_when_startup_fails(self):
        async def run_lifespan():
            async with main_module.lifespan(main_module.app):
                pass

        with patch.object(
            main_module,
            "_log_startup_configuration",
            side_effect=RuntimeError("startup failure"),
        ), patch.object(
            main_module,
            "close_db_pool",
            new_callable=AsyncMock,
        ) as close_pool, patch.object(
            main_module,
            "close_qdrant_client",
        ) as close_qdrant:
            with self.assertRaisesRegex(RuntimeError, "startup failure"):
                asyncio.run(run_lifespan())

        close_pool.assert_awaited_once()
        close_qdrant.assert_called_once()


if __name__ == "__main__":
    unittest.main()
