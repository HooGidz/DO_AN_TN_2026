import asyncio
import hmac
import json
import logging
import os
import re
import time
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional, Any
from uuid import UUID, uuid4
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from dotenv import load_dotenv

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from agents.executor import Executor
from agents.response_generator import ResponseGenerator
from db import (
    ContextOwnershipError,
    DatabaseUnavailableError,
    InvalidConversationHistoryError,
    append_conversation_history,
    close_db_pool,
    get_or_create_context,
    get_chat_history,
)
from tools.qdrant_search import close_qdrant_client

load_dotenv(Path(__file__).resolve().with_name(".env"))
logger = logging.getLogger("ai_service.main")
runtime_logger = logging.getLogger("uvicorn.error")


def _log_startup_configuration() -> None:
    ai_service_dir = Path(__file__).resolve().parent
    dotenv_paths = [
        ai_service_dir / ".env",
        ai_service_dir.parent / ".env",
    ]
    dotenv_file_exists = {
        str(dotenv_path): dotenv_path.is_file()
        for dotenv_path in dotenv_paths
    }
    record = {
        "service": "fastapi",
        "cwd": os.getcwd(),
        "dotenv_paths_checked": [str(path) for path in dotenv_paths],
        "dotenv_file_exists": dotenv_file_exists,
        "chatbot_internal_secret_configured": bool(
            os.getenv("CHATBOT_INTERNAL_SECRET", "").strip()
        ),
        "diagnostic_code": "FASTAPI_STARTUP_CONFIG",
    }
    runtime_logger.info(
        "service_startup_config %s",
        json.dumps(record, sort_keys=True, separators=(",", ":")),
    )


def _log_internal_auth_diagnostic(
    request: Optional[Request],
    accepted: bool,
) -> None:
    request_state = getattr(request, "state", None)
    record = {
        "correlation_id": getattr(request_state, "correlation_id", None),
        "phase": "internal_auth",
        "diagnostic_code": (
            "INTERNAL_AUTH_ACCEPTED"
            if accepted
            else "INTERNAL_AUTH_REJECTED"
        ),
    }
    runtime_logger.log(
        logging.INFO if accepted else logging.WARNING,
        "internal_auth_diagnostic %s",
        json.dumps(record, sort_keys=True, separators=(",", ":")),
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        _log_startup_configuration()
        yield
    finally:
        try:
            await close_db_pool()
        finally:
            await run_in_threadpool(close_qdrant_client)

app = FastAPI(
    title="AI Multi-Agent Chatbot Service",
    description="FastAPI service implementing 5-Agent pipeline for E-commerce & Clinic",
    version="1.0.0",
    lifespan=lifespan,
)

MAX_CHAT_REQUEST_BODY_BYTES = 100 * 1024


class ChatRequestGuardMiddleware:
    def __init__(self, app):
        self.application = app

    async def __call__(self, scope, receive, send):
        if (
            scope.get("type") != "http"
            or scope.get("method") != "POST"
            or scope.get("path") != "/api/v1/chat"
        ):
            await self.application(scope, receive, send)
            return

        request_state = scope.setdefault("state", {})
        internal_secrets = [
            value.decode("latin-1")
            for name, value in scope.get("headers", [])
            if name.lower() == b"x-chatbot-internal-secret"
        ]
        verified_user_ids = [
            value.decode("latin-1")
            for name, value in scope.get("headers", [])
            if name.lower() == b"x-chatbot-user-id"
        ]
        authenticated = (
            len(internal_secrets) == 1
            and len(verified_user_ids) == 1
            and _is_trusted_chat_request(
                internal_secrets[0],
                verified_user_ids[0],
            )
        )
        if not authenticated:
            request_state["diagnostic_code"] = "CHAT_INTERNAL_AUTH_ERROR"
            request_state["diagnostic_phase"] = "authentication"
            auth_record = {
                "correlation_id": request_state.get("correlation_id"),
                "phase": "internal_auth",
                "diagnostic_code": "INTERNAL_AUTH_REJECTED",
            }
            runtime_logger.warning(
                "internal_auth_diagnostic %s",
                json.dumps(auth_record, sort_keys=True, separators=(",", ":")),
            )
            response = _error_response(
                401,
                AUTH_REQUIRED_REPLY,
                "AUTH.REQUIRED",
            )
            await response(scope, receive, send)
            return

        request_state["diagnostic_phase"] = "validation"
        content_lengths = [
            value.decode("latin-1")
            for name, value in scope.get("headers", [])
            if name.lower() == b"content-length"
        ]
        if len(content_lengths) > 1 or (
            content_lengths
            and not re.fullmatch(r"[0-9]+", content_lengths[0])
        ):
            request_state["diagnostic_code"] = "CHAT_VALIDATION_ERROR"
            response = _error_response(
                400,
                "Tin nhắn hoặc phiên trò chuyện không hợp lệ.",
                "INPUT.INVALID",
            )
            await response(scope, receive, send)
            return
        if content_lengths and int(content_lengths[0]) > MAX_CHAT_REQUEST_BODY_BYTES:
            request_state["diagnostic_code"] = "CHAT_REQUEST_TOO_LARGE"
            response = _error_response(
                413,
                "Yêu cầu trò chuyện vượt quá giới hạn cho phép.",
                "INPUT.INVALID",
            )
            await response(scope, receive, send)
            return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > MAX_CHAT_REQUEST_BODY_BYTES:
                request_state["diagnostic_code"] = "CHAT_REQUEST_TOO_LARGE"
                response = _error_response(
                    413,
                    "Yêu cầu trò chuyện vượt quá giới hạn cho phép.",
                    "INPUT.INVALID",
                )
                await response(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        body_replayed = False

        async def replay_receive():
            nonlocal body_replayed
            if not body_replayed:
                body_replayed = True
                return {
                    "type": "http.request",
                    "body": bytes(body),
                    "more_body": False,
                }
            return await receive()

        incoming_messages = asyncio.Queue()
        disconnected = asyncio.Event()

        async def watch_disconnect():
            while True:
                message = await receive()
                await incoming_messages.put(message)
                if message["type"] == "http.disconnect":
                    disconnected.set()
                    return

        async def receive_with_disconnect():
            if not body_replayed:
                return await replay_receive()
            return await incoming_messages.get()

        application_task = asyncio.create_task(
            self.application(scope, receive_with_disconnect, send)
        )
        disconnect_task = asyncio.create_task(disconnected.wait())
        receive_task = asyncio.create_task(watch_disconnect())
        try:
            completed, _ = await asyncio.wait(
                (application_task, disconnect_task),
                return_when=asyncio.FIRST_COMPLETED,
            )
            if disconnect_task in completed and not application_task.done():
                application_task.cancel()
                await asyncio.gather(application_task, return_exceptions=True)
            else:
                await application_task
        finally:
            for task in (disconnect_task, receive_task):
                if not task.done():
                    task.cancel()
            if not application_task.done():
                application_task.cancel()
            await asyncio.gather(
                application_task,
                disconnect_task,
                receive_task,
                return_exceptions=True,
            )


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(ChatRequestGuardMiddleware)


def _validated_correlation_id(value: Optional[str]) -> Optional[str]:
    if not isinstance(value, str):
        return None
    try:
        parsed = UUID(value)
    except (ValueError, AttributeError):
        return None
    if str(parsed) != value.lower():
        return None
    return str(parsed)


def _set_request_phase(request: Optional[Request], phase: str) -> None:
    if request is not None:
        request.state.diagnostic_phase = phase


def _set_request_diagnostic(
    request: Optional[Request],
    diagnostic_code: str,
    phase: str,
    error: Optional[Exception] = None,
) -> None:
    if request is None:
        return
    request.state.diagnostic_code = diagnostic_code
    request.state.diagnostic_phase = phase
    if error is not None:
        error_name = type(error).__name__
        request.state.diagnostic_error_name = (
            error_name if re.fullmatch(r"[A-Za-z][A-Za-z0-9]{0,39}", error_name) else "Exception"
        )


def _diagnostic_code_for_status(status_code: int) -> str:
    return {
        400: "CHAT_VALIDATION_ERROR",
        401: "CHAT_INTERNAL_AUTH_ERROR",
        404: "CHAT_SESSION_UNAVAILABLE",
        413: "CHAT_REQUEST_TOO_LARGE",
        422: "CHAT_VALIDATION_ERROR",
        500: "CHAT_INTERNAL_ERROR",
        503: "CHAT_DATABASE_UNAVAILABLE",
    }.get(status_code, "CHAT_REQUEST_COMPLETED")


async def correlation_diagnostics(request: Request, call_next):
    if request.url.path != "/api/v1/chat":
        return await call_next(request)

    correlation_id = _validated_correlation_id(
        request.headers.get("x-correlation-id")
    ) or str(uuid4())
    request.state.correlation_id = correlation_id
    request.state.diagnostic_phase = "request"
    started_at = time.perf_counter()
    response = None

    try:
        response = await call_next(request)
        response.headers["X-Correlation-ID"] = correlation_id
        return response
    except Exception as exc:
        _set_request_diagnostic(
            request,
            "CHAT_UNEXPECTED_ERROR",
            "middleware",
            exc,
        )
        raise
    finally:
        status_code = response.status_code if response is not None else 500
        diagnostic_code = getattr(
            request.state,
            "diagnostic_code",
            _diagnostic_code_for_status(status_code),
        )
        error_name = getattr(request.state, "diagnostic_error_name", None)
        record = {
            "diagnostic_code": diagnostic_code,
            "correlation_id": correlation_id,
            "phase": getattr(request.state, "diagnostic_phase", "request"),
            "http_status": status_code,
            "upstream_status": None,
            "content_type": None,
            "error_name": error_name,
            "error_code": None,
            "duration_ms": max(
                0,
                round((time.perf_counter() - started_at) * 1000),
            ),
        }
        log_level = (
            logging.ERROR
            if status_code >= 500
            else logging.WARNING
            if status_code >= 400
            else logging.INFO
        )
        logger.log(
            log_level,
            "chat_diagnostic %s",
            json.dumps(record, sort_keys=True, separators=(",", ":")),
        )


app.middleware("http")(correlation_diagnostics)

input_processor = InputProcessor()
intent_classifier = IntentClassifier()
orchestrator = Orchestrator()
executor = Executor()
response_generator = ResponseGenerator()

class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    sessionId: Optional[str] = None
    message: Optional[str] = None
    text: Optional[str] = None
    customer_id: Optional[Any] = None
    user_id: Optional[Any] = None

    def get_raw_message(self) -> str:
        if self.message is not None and self.message.strip():
            return self.message
        return self.text or ""

    def get_clean_message(self) -> str:
        return self.get_raw_message().strip()

class ChatResponse(BaseModel):
    success: bool
    reply: str
    intent: str
    quick_replies: list

AUTH_REQUIRED_REPLY = (
    "Chào bạn! 😊\n\n"
    "Rất vui vì bạn quan tâm đến HoGi Cosmetic. Để sử dụng trợ lý AI và nhận tư vấn "
    "về sản phẩm, chăm sóc da cũng như các dịch vụ của chúng mình, bạn vui lòng "
    "đăng nhập hoặc đăng ký tài khoản nhé!\n\n"
    "Sau khi đăng nhập, mình sẽ sẵn sàng hỗ trợ bạn. 💚"
)
MAX_CLIENT_SESSION_ID_LENGTH = 200
MAX_CHAT_MESSAGE_LENGTH = 10000
STORAGE_UNAVAILABLE_REPLY = (
    "Lịch sử trò chuyện hiện chưa thể truy cập. Bạn vui lòng thử lại sau nhé."
)
SESSION_UNAVAILABLE_REPLY = (
    "Phiên trò chuyện không khả dụng. Bạn vui lòng tạo cuộc trò chuyện mới nhé."
)
HISTORY_INVALID_REPLY = (
    "Lịch sử trò chuyện hiện không thể xử lý. Bạn vui lòng thử lại sau nhé."
)


def _error_response(status_code: int, reply: str, intent: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "reply": reply,
            "intent": intent,
            "quick_replies": [],
        },
    )


@app.exception_handler(RequestValidationError)
async def chat_request_validation_error(
    request: Request,
    _: RequestValidationError,
) -> JSONResponse:
    _set_request_diagnostic(
        request,
        "CHAT_VALIDATION_ERROR",
        "validation",
    )
    return _error_response(
        422,
        "Tin nhắn hoặc phiên trò chuyện không hợp lệ.",
        "INPUT.INVALID",
    )


def _canonical_session_id(user_id: str, client_session_id: str) -> str:
    return f"account:{user_id}:session:{client_session_id}"


def _is_trusted_chat_request(
    supplied_secret: Optional[str],
    verified_user_id: Optional[str],
) -> bool:
    expected_secret = os.getenv("CHATBOT_INTERNAL_SECRET", "").strip()
    if not expected_secret or not supplied_secret or not verified_user_id:
        return False
    if not re.fullmatch(r"[1-9][0-9]{0,15}", verified_user_id):
        return False
    if int(verified_user_id) > 9007199254740991:
        return False
    try:
        secret_matches = hmac.compare_digest(
            supplied_secret.encode("utf-8"),
            expected_secret.encode("utf-8"),
        )
        return secret_matches
    except (TypeError, ValueError):
        return False


@app.get("/")
def read_root():
    return {"status": "running", "service": "AI Multi-Agent Chatbot Service", "port": 8000}

@app.get("/api/v1/chat/history")
async def chat_history(
    session_id: str,
    internal_secret: Optional[str] = Header(default=None, alias="X-Chatbot-Internal-Secret"),
    verified_user_id: Optional[str] = Header(default=None, alias="X-Chatbot-User-Id"),
):
    if not _is_trusted_chat_request(internal_secret, verified_user_id):
        raise HTTPException(status_code=401, detail="Authentication required")
    session_id = session_id.strip()
    if (not session_id or session_id.casefold() == "default_session"
        or len(session_id) > MAX_CLIENT_SESSION_ID_LENGTH
        or any(ord(c) < 32 or ord(c) == 127 for c in session_id)):
        raise HTTPException(status_code=400, detail="Invalid session")
    user_id = str(int(verified_user_id))
    try:
        history = await get_chat_history(_canonical_session_id(user_id, session_id), user_id)
        return {"success": True, "history": history}
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="History unavailable")
    except InvalidConversationHistoryError:
        raise HTTPException(status_code=500, detail="History unavailable")


@app.post("/api/v1/chat", response_model=ChatResponse)
async def chat_endpoint(
    payload: ChatRequest,
    request: Request = None,
    authorization: Optional[str] = Header(default=None),
    internal_secret: Optional[str] = Header(
        default=None,
        alias="X-Chatbot-Internal-Secret",
    ),
    verified_user_id: Optional[str] = Header(
        default=None,
        alias="X-Chatbot-User-Id",
    ),
):
    try:
        _set_request_phase(request, "authentication")
        authentication_accepted = _is_trusted_chat_request(
            internal_secret,
            verified_user_id,
        )
        _log_internal_auth_diagnostic(request, authentication_accepted)
        if not authentication_accepted:
            _set_request_diagnostic(
                request,
                "CHAT_INTERNAL_AUTH_ERROR",
                "authentication",
            )
            return _error_response(401, AUTH_REQUIRED_REPLY, "AUTH.REQUIRED")

        authenticated_customer_id = str(int(verified_user_id))
        client_session_id = payload.session_id or payload.sessionId
        if not isinstance(client_session_id, str):
            _set_request_diagnostic(
                request,
                "CHAT_VALIDATION_ERROR",
                "validation",
            )
            return _error_response(
                400,
                "Tin nhắn hoặc phiên trò chuyện không hợp lệ.",
                "INPUT.INVALID",
            )
        client_session_id = client_session_id.strip()
        if (
            not client_session_id
            or client_session_id.casefold() == "default_session"
            or len(client_session_id) > MAX_CLIENT_SESSION_ID_LENGTH
            or any(
                ord(character) < 32 or ord(character) == 127
                for character in client_session_id
            )
        ):
            _set_request_diagnostic(
                request,
                "CHAT_VALIDATION_ERROR",
                "validation",
            )
            return _error_response(
                400,
                "Tin nhắn hoặc phiên trò chuyện không hợp lệ.",
                "INPUT.INVALID",
            )

        raw_message = payload.get_raw_message()
        clean_message = raw_message.strip()
        user_timestamp = datetime.now(timezone.utc).isoformat()
        if not clean_message:
            _set_request_diagnostic(
                request,
                "CHAT_VALIDATION_ERROR",
                "validation",
            )
            return _error_response(
                400,
                "Tin nhắn hoặc phiên trò chuyện không hợp lệ.",
                "INPUT.INVALID",
            )
        if len(raw_message) > MAX_CHAT_MESSAGE_LENGTH:
            _set_request_diagnostic(
                request,
                "CHAT_VALIDATION_ERROR",
                "validation",
            )
            return _error_response(
                413,
                "Tin nhắn vượt quá giới hạn độ dài cho phép.",
                "INPUT.INVALID",
            )

        clean_session = _canonical_session_id(
            authenticated_customer_id,
            client_session_id,
        )
        _set_request_phase(request, "memory_read")
        context_record = await get_or_create_context(
            clean_session,
            authenticated_customer_id,
        )
        processed_input = input_processor.process(
            session_id=clean_session,
            message=raw_message,
            customer_id=authenticated_customer_id,
            history=context_record["conversation_history"],
        )

        _set_request_phase(request, "chat_pipeline")
        intent_result = await intent_classifier.run(processed_input)

        plan = orchestrator.orchestrate(
            intent_result.to_dict(),
            processed_input.message,
            customer_id=authenticated_customer_id,
            context=processed_input.context,
            history=processed_input.history[-10:],
        )

        execution_result = await run_in_threadpool(executor.execute, plan, authorization)

        reply, quick_replies = await response_generator.generate(
            intent=intent_result.intent,
            plan=plan,
            execution_result=execution_result,
            message=clean_message,
            history=processed_input.history,
            language_code=getattr(processed_input, "language", "vi"),
        )

        _set_request_phase(request, "memory_write")
        await append_conversation_history(
            clean_session,
            authenticated_customer_id,
            clean_message,
            reply,
            user_timestamp,
        )

        return {
            "success": True,
            "reply": reply,
            "intent": intent_result.intent,
            "quick_replies": quick_replies,
        }

    except ContextOwnershipError:
        _set_request_diagnostic(
            request,
            "CHAT_SESSION_UNAVAILABLE",
            getattr(getattr(request, "state", None), "diagnostic_phase", "memory"),
        )
        return _error_response(
            404,
            SESSION_UNAVAILABLE_REPLY,
            "SESSION.UNAVAILABLE",
        )
    except DatabaseUnavailableError as exc:
        _set_request_diagnostic(
            request,
            "CHAT_DATABASE_UNAVAILABLE",
            getattr(getattr(request, "state", None), "diagnostic_phase", "memory"),
            exc,
        )
        return _error_response(
            503,
            STORAGE_UNAVAILABLE_REPLY,
            "SERVICE.UNAVAILABLE",
        )
    except InvalidConversationHistoryError as exc:
        _set_request_diagnostic(
            request,
            "CHAT_HISTORY_INVALID",
            "memory_read",
            exc,
        )
        return _error_response(
            500,
            HISTORY_INVALID_REPLY,
            "HISTORY.INVALID",
        )
    except HTTPException as he:
        _set_request_diagnostic(
            request,
            "CHAT_HTTP_EXCEPTION",
            "chat_pipeline",
            he,
        )
        return _error_response(
            he.status_code,
            "Không thể xử lý yêu cầu trò chuyện.",
            "CHAT.ERROR",
        )
    except Exception as exc:
        _set_request_diagnostic(
            request,
            "CHAT_UNEXPECTED_ERROR",
            getattr(getattr(request, "state", None), "diagnostic_phase", "chat_pipeline"),
            exc,
        )
        return _error_response(
            500,
            "Hiện chưa thể xử lý cuộc trò chuyện. Bạn vui lòng thử lại sau nhé.",
            "CHAT.ERROR",
        )

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("AI_SERVICE_HOST", "127.0.0.1")
    uvicorn.run("main:app", host=host, port=port, reload=True)
