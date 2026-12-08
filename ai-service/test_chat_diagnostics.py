import asyncio
import json
import os
import re
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch
from uuid import UUID

import dotenv

original_dotenv_load = dotenv.load_dotenv
dotenv.load_dotenv = lambda *args, **kwargs: False
try:
    from fastapi.testclient import TestClient
    import main as main_module
finally:
    dotenv.load_dotenv = original_dotenv_load


INTERNAL_SECRET = "PRIVATE_INTERNAL_SECRET"
CORRELATION_ID = "2c031f4c-9a5d-4c36-9d6f-6ef47a862783"
PRIVATE_VALUES = (
    INTERNAL_SECRET,
    "PRIVATE_TOKEN",
    "PRIVATE_CHAT_MESSAGE",
    "PRIVATE_SESSION_ID",
    "PRIVATE_USER_ID",
    "PRIVATE_DATABASE_URL",
)


def _diagnostic_record(log_output):
    line = next(
        line for line in log_output.splitlines()
        if "chat_diagnostic " in line
    )
    return json.loads(line.split("chat_diagnostic ", 1)[1])


def _startup_record(log_output):
    line = next(
        line for line in log_output.splitlines()
        if "service_startup_config " in line
    )
    return json.loads(line.split("service_startup_config ", 1)[1])


def _internal_auth_record(log_output):
    line = next(
        line for line in log_output.splitlines()
        if "internal_auth_diagnostic " in line
    )
    return json.loads(line.split("internal_auth_diagnostic ", 1)[1])


class ChatDiagnosticsTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main_module.app)

    def _chat(self, correlation_id=None, authenticated=False, message=None):
        headers = {}
        if correlation_id is not None:
            headers["X-Correlation-ID"] = correlation_id
        if authenticated:
            headers.update(
                {
                    "X-Chatbot-Internal-Secret": INTERNAL_SECRET,
                    "X-Chatbot-User-Id": "73194",
                    "Authorization": f"Bearer {PRIVATE_VALUES[1]}",
                }
            )
        return self.client.post(
            "/api/v1/chat",
            headers=headers,
            json={
                "message": message if message is not None else PRIVATE_VALUES[2],
                "session_id": PRIVATE_VALUES[3],
                "user_id": PRIVATE_VALUES[4],
            },
        )

    @staticmethod
    def _assert_response_contract(response):
        assert set(response.json()) == {
            "success",
            "reply",
            "intent",
            "quick_replies",
        }

    def test_valid_correlation_id_is_used_in_log_and_response(self):
        with self.assertLogs("ai_service.main", level="WARNING") as captured:
            response = self._chat(CORRELATION_ID)

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.headers["X-Correlation-ID"], CORRELATION_ID)
        self._assert_response_contract(response)
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["correlation_id"], CORRELATION_ID)
        self.assertEqual(record["diagnostic_code"], "CHAT_INTERNAL_AUTH_ERROR")
        self.assertEqual(record["http_status"], 401)

    def test_missing_correlation_id_generates_uuid(self):
        with self.assertLogs("ai_service.main", level="WARNING") as captured:
            response = self._chat()

        generated_id = response.headers["X-Correlation-ID"]
        self.assertEqual(str(UUID(generated_id)), generated_id)
        self.assertNotEqual(generated_id, CORRELATION_ID)
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["correlation_id"], generated_id)

    def test_invalid_correlation_id_is_replaced_with_uuid(self):
        with self.assertLogs("ai_service.main", level="WARNING"):
            response = self._chat("not-a-uuid")

        generated_id = response.headers["X-Correlation-ID"]
        self.assertEqual(str(UUID(generated_id)), generated_id)
        self.assertNotEqual(generated_id, "not-a-uuid")

    def test_internal_auth_failure_has_safe_diagnostic_and_unchanged_response(self):
        with self.assertLogs("ai_service.main", level="WARNING") as captured, self.assertLogs(
            "uvicorn.error",
            level="WARNING",
        ) as auth_captured:
            response = self._chat(CORRELATION_ID)

        self.assertEqual(response.status_code, 401)
        self._assert_response_contract(response)
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["diagnostic_code"], "CHAT_INTERNAL_AUTH_ERROR")
        self.assertEqual(record["phase"], "authentication")
        auth_logs = "\n".join(auth_captured.output)
        auth_record = _internal_auth_record(auth_logs)
        self.assertEqual(auth_record["correlation_id"], CORRELATION_ID)
        self.assertEqual(auth_record["phase"], "internal_auth")
        self.assertEqual(auth_record["diagnostic_code"], "INTERNAL_AUTH_REJECTED")
        self.assertEqual(
            set(auth_record),
            {"correlation_id", "phase", "diagnostic_code"},
        )
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, auth_logs)

    def test_internal_auth_rejects_malformed_body_before_json_validation(self):
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
        ) as get_context, self.assertLogs(
            "ai_service.main",
            level="WARNING",
        ) as captured, self.assertLogs(
            "uvicorn.error",
            level="WARNING",
        ):
            response = self.client.post(
                "/api/v1/chat",
                headers={
                    "Content-Type": "application/json",
                    "X-Correlation-ID": CORRELATION_ID,
                },
                content=b"{malformed",
            )

        self.assertEqual(response.status_code, 401)
        self._assert_response_contract(response)
        self.assertEqual(response.headers["X-Correlation-ID"], CORRELATION_ID)
        self.assertEqual(
            _diagnostic_record("\n".join(captured.output))["diagnostic_code"],
            "CHAT_INTERNAL_AUTH_ERROR",
        )
        get_context.assert_not_awaited()

    def test_authenticated_malformed_json_returns_safe_chat_contract(self):
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
        ) as get_context, self.assertLogs(
            "ai_service.main",
            level="WARNING",
        ):
            response = self.client.post(
                "/api/v1/chat",
                headers={
                    "Content-Type": "application/json",
                    "X-Chatbot-Internal-Secret": INTERNAL_SECRET,
                    "X-Chatbot-User-Id": "73194",
                },
                content=b"{malformed",
            )

        self.assertEqual(response.status_code, 422)
        self._assert_response_contract(response)
        self.assertEqual(response.json()["intent"], "INPUT.INVALID")
        get_context.assert_not_awaited()

    def test_oversized_request_is_rejected_before_pipeline(self):
        body = b'{"message":"' + (
            b"x" * main_module.MAX_CHAT_REQUEST_BODY_BYTES
        ) + b'","session_id":"session"}'
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
        ) as get_context, patch.object(
            main_module.input_processor,
            "process",
        ) as process:
            response = self.client.post(
                "/api/v1/chat",
                headers={
                    "X-Chatbot-Internal-Secret": INTERNAL_SECRET,
                    "X-Chatbot-User-Id": "73194",
                },
                content=body,
            )

        self.assertEqual(response.status_code, 413)
        self._assert_response_contract(response)
        self.assertEqual(response.json()["intent"], "INPUT.INVALID")
        get_context.assert_not_awaited()
        process.assert_not_called()

    def test_overlong_message_is_rejected_before_database_access(self):
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
        ) as get_context:
            response = self.client.post(
                "/api/v1/chat",
                headers={
                    "X-Chatbot-Internal-Secret": INTERNAL_SECRET,
                    "X-Chatbot-User-Id": "73194",
                },
                json={
                    "message": "x" * (main_module.MAX_CHAT_MESSAGE_LENGTH + 1),
                    "session_id": "session",
                },
            )

        self.assertEqual(response.status_code, 413)
        self._assert_response_contract(response)
        get_context.assert_not_awaited()

    def test_client_disconnect_cancels_the_chat_application_task(self):
        async def run_disconnect_case():
            body = b'{"message":"hello","session_id":"session"}'
            body_sent = False
            disconnect_allowed = asyncio.Event()
            application_started = asyncio.Event()
            application_cancelled = asyncio.Event()

            async def receive():
                nonlocal body_sent
                if not body_sent:
                    body_sent = True
                    return {
                        "type": "http.request",
                        "body": body,
                        "more_body": False,
                    }
                await disconnect_allowed.wait()
                return {"type": "http.disconnect"}

            async def application(_scope, application_receive, _send):
                request_body = await application_receive()
                self.assertEqual(request_body["body"], body)
                application_started.set()
                try:
                    await asyncio.Event().wait()
                except asyncio.CancelledError:
                    application_cancelled.set()
                    raise

            scope = {
                "type": "http",
                "method": "POST",
                "path": "/api/v1/chat",
                "headers": [
                    (b"content-length", str(len(body)).encode("ascii")),
                    (
                        b"x-chatbot-internal-secret",
                        INTERNAL_SECRET.encode("ascii"),
                    ),
                    (b"x-chatbot-user-id", b"73194"),
                ],
                "state": {},
            }
            middleware = main_module.ChatRequestGuardMiddleware(application)
            task = asyncio.create_task(middleware(scope, receive, lambda *_: None))
            await asyncio.wait_for(application_started.wait(), timeout=1)
            disconnect_allowed.set()
            await asyncio.wait_for(task, timeout=1)
            self.assertTrue(application_cancelled.is_set())

        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ):
            asyncio.run(run_disconnect_case())

    def test_startup_diagnostic_reports_missing_secret_without_environment_data(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(
            Path,
            "is_file",
            return_value=False,
        ), self.assertLogs("uvicorn.error", level="INFO") as captured:
            main_module._log_startup_configuration()

        logs = "\n".join(captured.output)
        record = _startup_record(logs)
        self.assertEqual(record["service"], "fastapi")
        self.assertEqual(record["cwd"], os.getcwd())
        self.assertEqual(
            record["dotenv_paths_checked"],
            [
                str(Path(main_module.__file__).resolve().parent / ".env"),
                str(Path(main_module.__file__).resolve().parent.parent / ".env"),
            ],
        )
        self.assertEqual(
            record["dotenv_file_exists"],
            {path: False for path in record["dotenv_paths_checked"]},
        )
        self.assertFalse(record["chatbot_internal_secret_configured"])
        self.assertEqual(record["diagnostic_code"], "FASTAPI_STARTUP_CONFIG")
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, logs)

    def test_startup_diagnostic_reports_empty_or_whitespace_secret_as_unconfigured(self):
        for secret in ("", " \t "):
            with self.subTest(secret_configured=bool(secret.strip())), patch.dict(
                os.environ,
                {"CHATBOT_INTERNAL_SECRET": secret},
            ), patch.object(
                Path,
                "is_file",
                return_value=True,
            ), self.assertLogs("uvicorn.error", level="INFO") as captured:
                main_module._log_startup_configuration()

            record = _startup_record("\n".join(captured.output))
            self.assertFalse(record["chatbot_internal_secret_configured"])

    def test_startup_diagnostic_reports_configured_secret_without_logging_it(self):
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), patch.object(
            Path,
            "is_file",
            return_value=True,
        ), self.assertLogs("uvicorn.error", level="INFO") as captured:
            main_module._log_startup_configuration()

        logs = "\n".join(captured.output)
        record = _startup_record(logs)
        self.assertTrue(record["chatbot_internal_secret_configured"])
        self.assertTrue(all(record["dotenv_file_exists"].values()))
        self.assertEqual(
            set(record),
            {
                "service",
                "cwd",
                "dotenv_paths_checked",
                "dotenv_file_exists",
                "chatbot_internal_secret_configured",
                "diagnostic_code",
            },
        )
        self.assertNotIn('"parsed"', logs)
        self.assertNotIn('"environment"', logs)
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, logs)

    def test_startup_diagnostics_are_emitted_from_lifespan(self):
        async def run_lifespan():
            async with main_module.lifespan(main_module.app):
                pass

        with patch.dict(os.environ, {}, clear=True), patch.object(
            Path,
            "is_file",
            return_value=False,
        ), patch.object(
            main_module,
            "close_db_pool",
            new_callable=AsyncMock,
        ), self.assertLogs("uvicorn.error", level="INFO") as captured:
            asyncio.run(run_lifespan())

        self.assertEqual(
            _startup_record("\n".join(captured.output))["diagnostic_code"],
            "FASTAPI_STARTUP_CONFIG",
        )

    def test_invalid_request_has_validation_diagnostic_and_keeps_400(self):
        with patch.dict(os.environ, {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET}), self.assertLogs(
            "ai_service.main",
            level="WARNING",
        ) as captured:
            response = self._chat(
                CORRELATION_ID,
                authenticated=True,
                message=" ",
            )

        self.assertEqual(response.status_code, 400)
        self._assert_response_contract(response)
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["diagnostic_code"], "CHAT_VALIDATION_ERROR")
        self.assertEqual(record["http_status"], 400)

    def test_framework_validation_error_keeps_422_and_gets_correlation_header(self):
        with patch.dict(
            os.environ,
            {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET},
        ), self.assertLogs("ai_service.main", level="WARNING") as captured:
            response = self.client.post(
                "/api/v1/chat",
                headers={
                    "X-Correlation-ID": CORRELATION_ID,
                    "X-Chatbot-Internal-Secret": INTERNAL_SECRET,
                    "X-Chatbot-User-Id": "73194",
                },
                json={"message": [], "session_id": PRIVATE_VALUES[3]},
            )

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.headers["X-Correlation-ID"], CORRELATION_ID)
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["diagnostic_code"], "CHAT_VALIDATION_ERROR")
        self.assertEqual(record["http_status"], 422)

    def test_database_failure_logs_code_without_exception_message(self):
        with patch.dict(os.environ, {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET}), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            side_effect=main_module.DatabaseUnavailableError(PRIVATE_VALUES[5]),
        ), self.assertLogs("ai_service.main", level="ERROR") as captured:
            response = self._chat(CORRELATION_ID, authenticated=True)

        self.assertEqual(response.status_code, 503)
        self._assert_response_contract(response)
        logs = "\n".join(captured.output)
        record = _diagnostic_record(logs)
        self.assertEqual(record["diagnostic_code"], "CHAT_DATABASE_UNAVAILABLE")
        self.assertEqual(record["error_name"], "DatabaseUnavailableError")
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, logs)

    def test_unexpected_error_logs_type_only_and_keeps_500_contract(self):
        with patch.dict(os.environ, {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET}), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            side_effect=RuntimeError(PRIVATE_VALUES[2]),
        ), self.assertLogs("ai_service.main", level="ERROR") as captured:
            response = self._chat(CORRELATION_ID, authenticated=True)

        self.assertEqual(response.status_code, 500)
        self._assert_response_contract(response)
        logs = "\n".join(captured.output)
        record = _diagnostic_record(logs)
        self.assertEqual(record["diagnostic_code"], "CHAT_UNEXPECTED_ERROR")
        self.assertEqual(record["error_name"], "RuntimeError")
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, logs)

    def test_successful_chat_keeps_contract_and_adds_correlation_header(self):
        processed = type(
            "Processed",
            (),
            {
                "session_id": "private-in-memory-session",
                "message": "xin chao",
                "history": [],
                "context": {},
            },
        )()
        intent_result = type(
            "Intent",
            (),
            {
                "intent": "GREETING",
                "to_dict": lambda self: {
                    "intent": "GREETING",
                    "confidence": 0.9,
                    "entities": {},
                    "secondary_intents": [],
                },
            },
        )()
        with patch.dict(os.environ, {"CHATBOT_INTERNAL_SECRET": INTERNAL_SECRET}), patch.object(
            main_module,
            "get_or_create_context",
            new_callable=AsyncMock,
            return_value={"conversation_history": []},
        ), patch.object(
            main_module.input_processor,
            "process",
            return_value=processed,
        ), patch.object(
            main_module.intent_classifier,
            "run",
            new_callable=AsyncMock,
            return_value=intent_result,
        ), patch.object(
            main_module.orchestrator,
            "orchestrate",
            return_value={"response_mode": "conversation", "actions": []},
        ), patch.object(
            main_module.executor,
            "execute",
            return_value={"status": "success", "actions": []},
        ), patch.object(
            main_module.response_generator,
            "generate",
            new_callable=AsyncMock,
            return_value=("Chào bạn!", ["Tìm sản phẩm"]),
        ), patch.object(
            main_module,
            "append_conversation_history",
            new_callable=AsyncMock,
        ), self.assertLogs("ai_service.main", level="INFO") as captured, self.assertLogs(
            "uvicorn.error",
            level="INFO",
        ) as auth_captured:
            response = self._chat(CORRELATION_ID, authenticated=True, message="Xin chào")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["X-Correlation-ID"], CORRELATION_ID)
        self._assert_response_contract(response)
        self.assertTrue(response.json()["success"])
        record = _diagnostic_record("\n".join(captured.output))
        self.assertEqual(record["diagnostic_code"], "CHAT_REQUEST_COMPLETED")
        self.assertTrue(re.fullmatch(r"[a-z_]+", record["phase"]))
        self.assertGreaterEqual(record["duration_ms"], 0)
        auth_logs = "\n".join(auth_captured.output)
        auth_record = _internal_auth_record(auth_logs)
        self.assertEqual(auth_record["correlation_id"], CORRELATION_ID)
        self.assertEqual(auth_record["phase"], "internal_auth")
        self.assertEqual(auth_record["diagnostic_code"], "INTERNAL_AUTH_ACCEPTED")
        self.assertEqual(
            set(auth_record),
            {"correlation_id", "phase", "diagnostic_code"},
        )
        for private_value in PRIVATE_VALUES:
            self.assertNotIn(private_value, auth_logs)


if __name__ == "__main__":
    unittest.main()
