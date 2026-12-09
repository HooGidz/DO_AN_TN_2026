import asyncio
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import asyncpg
from dotenv import load_dotenv

AI_SERVICE_DIR = Path(__file__).resolve().parent
load_dotenv(AI_SERVICE_DIR / ".env")
load_dotenv(AI_SERVICE_DIR.parent / ".env")
logger = logging.getLogger("ai_service.db")

DATABASE_URL = os.getenv("DATABASE_URL")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_NAME = os.getenv("DB_NAME")

_pool: Optional[asyncpg.Pool] = None
_pool_lock = asyncio.Lock()
MAX_HISTORY_MESSAGES = 20
MAX_SESSION_ID_LENGTH = 256
DB_CONNECT_TIMEOUT_SECONDS = 5.0
DB_ACQUIRE_TIMEOUT_SECONDS = 5.0
DB_CLOSE_TIMEOUT_SECONDS = 5.0


class DatabaseUnavailableError(RuntimeError):
    pass


class ContextOwnershipError(RuntimeError):
    pass


class InvalidConversationHistoryError(RuntimeError):
    pass


_DATABASE_OPERATION_ERRORS = (
    DatabaseUnavailableError,
    asyncpg.PostgresError,
    asyncpg.InterfaceError,
    OSError,
    TimeoutError,
    ValueError,
)


def _database_is_configured() -> bool:
    return bool(DATABASE_URL and DATABASE_URL.strip()) or all(
        bool(value and str(value).strip())
        for value in (DB_USER, DB_PASSWORD, DB_HOST, DB_NAME)
    )


async def get_db_pool() -> asyncpg.Pool:
    global _pool
    if not _database_is_configured():
        raise DatabaseUnavailableError("PostgreSQL is not configured")
    if _pool is not None and not _pool._closed:
        return _pool

    async with _pool_lock:
        if _pool is not None and not _pool._closed:
            return _pool
        try:
            if DATABASE_URL:
                _pool = await asyncpg.create_pool(
                    dsn=DATABASE_URL,
                    min_size=1,
                    max_size=10,
                    command_timeout=15.0,
                    timeout=DB_CONNECT_TIMEOUT_SECONDS,
                )
            else:
                _pool = await asyncpg.create_pool(
                    user=DB_USER,
                    password=DB_PASSWORD,
                    host=DB_HOST,
                    port=DB_PORT,
                    database=DB_NAME,
                    min_size=1,
                    max_size=10,
                    command_timeout=15.0,
                    timeout=DB_CONNECT_TIMEOUT_SECONDS,
                )
            return _pool
        except _DATABASE_OPERATION_ERRORS as exc:
            _pool = None
            logger.warning("PostgreSQL pool unavailable (%s)", type(exc).__name__)
            raise DatabaseUnavailableError("PostgreSQL pool unavailable") from exc


async def close_db_pool() -> None:
    global _pool
    if _pool is not None and not _pool._closed:
        try:
            await asyncio.wait_for(
                _pool.close(),
                timeout=DB_CLOSE_TIMEOUT_SECONDS,
            )
        except asyncio.TimeoutError:
            _pool.terminate()
            logger.warning("PostgreSQL pool close timed out")
        except _DATABASE_OPERATION_ERRORS as exc:
            logger.warning("Error closing PostgreSQL pool (%s)", type(exc).__name__)
        finally:
            _pool = None


def _decode_history(raw: Any) -> List[Dict[str, Any]]:
    if raw is None:
        return []
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise InvalidConversationHistoryError(
                "Stored conversation history is invalid JSON"
            ) from exc
    if not isinstance(raw, list):
        raise InvalidConversationHistoryError(
            "Stored conversation history must be a JSON array"
        )

    history = []
    for entry in raw:
        if (
            not isinstance(entry, dict)
            or entry.get("role") not in {"user", "assistant"}
            or not isinstance(entry.get("content"), str)
        ):
            raise InvalidConversationHistoryError(
                "Stored conversation history contains an invalid message"
            )
        message = {"role": entry["role"], "content": entry["content"]}
        if isinstance(entry.get("timestamp"), str):
            message["timestamp"] = entry["timestamp"]
        history.append(message)
    return history


async def get_chat_history(session_id: str, user_id: str) -> List[Dict[str, Any]]:
    pool = await get_db_pool()
    try:
        async with pool.acquire(timeout=DB_ACQUIRE_TIMEOUT_SECONDS) as conn:
            row = await conn.fetchrow(
                "SELECT conversation_history FROM public.tbl_chatbotcontext WHERE session_id = $1 AND user_id = $2",
                session_id, user_id,
            )
            return _decode_history(row["conversation_history"]) if row else []
    except _DATABASE_OPERATION_ERRORS as exc:
        raise DatabaseUnavailableError("Could not load chatbot history") from exc


async def get_or_create_context(
    session_id: str, user_id: str
) -> Dict[str, Any]:
    clean_session = str(session_id).strip() if isinstance(session_id, str) else ""
    clean_user = str(user_id).strip() if isinstance(user_id, str) else ""
    if (
        not clean_session
        or clean_session.casefold() == "default_session"
        or len(clean_session) > MAX_SESSION_ID_LENGTH
    ):
        raise ValueError("Invalid chatbot session ID")
    if not clean_user:
        raise ValueError("Verified chatbot user ID is required")

    pool = await get_db_pool()
    try:
        async with pool.acquire(timeout=DB_ACQUIRE_TIMEOUT_SECONDS) as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    """
                    INSERT INTO public.tbl_chatbotcontext
                    (session_id, user_id, conversation_history, status)
                    VALUES ($1, $2, '[]'::jsonb, 'active')
                    ON CONFLICT (session_id) DO NOTHING
                    RETURNING session_id, user_id, conversation_history, status
                    """,
                    clean_session,
                    clean_user,
                )
                if row is None:
                    row = await conn.fetchrow(
                        """
                        SELECT session_id, user_id, conversation_history, status
                        FROM public.tbl_chatbotcontext
                        WHERE session_id = $1 AND user_id = $2
                        """,
                        clean_session,
                        clean_user,
                    )
                if row is None:
                    raise ContextOwnershipError(
                        "Chatbot session is unavailable to this user"
                    )
            return {
                "session_id": row["session_id"],
                "user_id": row["user_id"],
                "conversation_history": _decode_history(row["conversation_history"]),
                "status": row["status"] or "active",
            }
    except (ContextOwnershipError, InvalidConversationHistoryError):
        raise
    except _DATABASE_OPERATION_ERRORS as exc:
        logger.warning("Could not load chatbot context (%s)", type(exc).__name__)
        raise DatabaseUnavailableError("Could not load chatbot context") from exc


async def append_conversation_history(
    session_id: str,
    user_id: str,
    user_message: str,
    assistant_reply: str,
    user_timestamp: Optional[str] = None,
) -> None:
    clean_session = str(session_id).strip() if isinstance(session_id, str) else ""
    clean_user = str(user_id).strip() if isinstance(user_id, str) else ""
    if (
        not clean_session
        or clean_session.casefold() == "default_session"
        or len(clean_session) > MAX_SESSION_ID_LENGTH
    ):
        raise ValueError("Invalid chatbot session ID")
    if not clean_user:
        raise ValueError("Verified chatbot user ID is required")
    if not isinstance(user_message, str) or not isinstance(assistant_reply, str):
        raise ValueError("Chatbot messages must be strings")

    pool = await get_db_pool()
    try:
        async with pool.acquire(timeout=DB_ACQUIRE_TIMEOUT_SECONDS) as conn:
            async with conn.transaction():
                row = await conn.fetchrow(
                    """
                    SELECT COALESCE(conversation_history, '[]'::jsonb)
                           AS conversation_history
                    FROM public.tbl_chatbotcontext
                    WHERE session_id = $1 AND user_id = $2
                    FOR UPDATE
                    """,
                    clean_session,
                    clean_user,
                )
                if row is None:
                    raise ContextOwnershipError(
                        "Chatbot session is unavailable to this user"
                    )

                history = _decode_history(row["conversation_history"])
                reply_timestamp = datetime.now(timezone.utc).isoformat()
                history.extend(
                    [
                        {"role": "user", "content": user_message, "timestamp": user_timestamp or reply_timestamp},
                        {"role": "assistant", "content": assistant_reply, "timestamp": reply_timestamp},
                    ]
                )
                history = history[-MAX_HISTORY_MESSAGES:]
                result = await conn.execute(
                    """
                    UPDATE public.tbl_chatbotcontext
                    SET conversation_history = $3::jsonb,
                        updated_at = NOW()
                    WHERE session_id = $1 AND user_id = $2
                    """,
                    clean_session,
                    clean_user,
                    json.dumps(history, ensure_ascii=False),
                )
                if result != "UPDATE 1":
                    raise ContextOwnershipError(
                        "Chatbot session is unavailable to this user"
                    )
    except (ContextOwnershipError, InvalidConversationHistoryError):
        raise
    except _DATABASE_OPERATION_ERRORS as exc:
        logger.warning("Could not append chatbot context (%s)", type(exc).__name__)
        raise DatabaseUnavailableError("Could not append chatbot context") from exc


async def get_template_response(
    intent_key: str, language_code: str = "vi"
) -> Optional[str]:
    clean_intent = str(intent_key or "").strip().upper()
    clean_language = str(language_code or "vi").strip().lower()
    try:
        pool = await get_db_pool()
        async with pool.acquire(timeout=DB_ACQUIRE_TIMEOUT_SECONDS) as conn:
            row = await conn.fetchrow(
                """
                SELECT template_text
                FROM public.tbl_chatbotresponses
                WHERE UPPER(intent_key) = $1
                  AND LOWER(language_code) = $2
                LIMIT 1
                """,
                clean_intent,
                clean_language,
            )
            return row["template_text"] if row and row["template_text"] else None
    except _DATABASE_OPERATION_ERRORS as exc:
        logger.warning("Could not load chatbot response template (%s)", type(exc).__name__)
        return None


async def log_analytics(
    session_id: str,
    intent_detected: str,
    response_time_ms: int,
    llm_fallback_used: bool = False,
    user_feedback_rating: Optional[int] = None,
) -> Optional[str]:
    clean_session = str(session_id or "default_session").strip() or "default_session"
    event_id = uuid.uuid4()
    try:
        pool = await get_db_pool()
        async with pool.acquire(timeout=DB_ACQUIRE_TIMEOUT_SECONDS) as conn:
            await conn.execute(
                """
                INSERT INTO public.tbl_chatbotanalytics
                    (event_id, session_id, intent_detected, response_time_ms,
                     llm_fallback_used, user_feedback_rating, event_timestamp)
                VALUES ($1, $2, $3, $4, $5, $6, NOW())
                """,
                event_id,
                clean_session,
                str(intent_detected or "UNKNOWN"),
                max(0, int(response_time_ms)),
                bool(llm_fallback_used),
                user_feedback_rating,
            )
        return str(event_id)
    except Exception as exc:
        logger.warning("Could not record chatbot analytics (%s)", type(exc).__name__)
        return None
