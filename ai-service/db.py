import asyncio
import json
import logging
import os
import uuid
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


def _database_is_configured() -> bool:
    return bool(DATABASE_URL) or all(
        value is not None for value in (DB_USER, DB_PASSWORD, DB_HOST, DB_NAME)
    )


async def get_db_pool() -> Optional[asyncpg.Pool]:
    global _pool
    if not _database_is_configured():
        return None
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
                )
            return _pool
        except Exception as exc:
            _pool = None
            logger.warning("PostgreSQL pool unavailable (%s)", type(exc).__name__)
            return None


async def close_db_pool() -> None:
    global _pool
    if _pool is not None and not _pool._closed:
        try:
            await _pool.close()
        except Exception as exc:
            logger.warning("Error closing PostgreSQL pool (%s)", type(exc).__name__)
        finally:
            _pool = None


def _decode_history(raw: Any) -> List[Dict[str, Any]]:
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError:
            logger.warning("Stored conversation history is invalid JSON")
            return []
    if not isinstance(raw, list):
        return []
    return [entry for entry in raw if isinstance(entry, dict)]


async def get_or_create_context(
    session_id: str, user_id: Optional[str] = None
) -> Dict[str, Any]:
    clean_session = str(session_id or "default_session").strip() or "default_session"
    clean_user = str(user_id).strip() if user_id is not None else None
    clean_user = clean_user or None
    pool = await get_db_pool()
    if pool is None:
        return {
            "session_id": clean_session,
            "user_id": clean_user,
            "conversation_history": [],
            "status": "active",
        }

    try:
        async with pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                INSERT INTO public.tbl_chatbotcontext AS existing_context
                    (session_id, user_id, conversation_history, status)
                VALUES ($1, $2, '[]'::jsonb, 'active')
                ON CONFLICT (session_id) DO UPDATE
                    SET user_id = COALESCE(
                        existing_context.user_id,
                        EXCLUDED.user_id
                    ),
                    updated_at = NOW()
                RETURNING session_id, user_id, conversation_history, status
                """,
                clean_session,
                clean_user,
            )
            if row is None:
                raise RuntimeError("Context upsert returned no row")
            return {
                "session_id": row["session_id"],
                "user_id": row["user_id"],
                "conversation_history": _decode_history(row["conversation_history"]),
                "status": row["status"] or "active",
            }
    except Exception as exc:
        logger.warning("Could not load chatbot context (%s)", type(exc).__name__)
        return {
            "session_id": clean_session,
            "user_id": clean_user,
            "conversation_history": [],
            "status": "active",
        }


async def append_conversation_history(
    session_id: str,
    user_message: str,
    assistant_reply: str,
    max_history: int = 20,
) -> None:
    clean_session = str(session_id or "default_session").strip() or "default_session"
    pool = await get_db_pool()
    if pool is None:
        return
    messages = json.dumps(
        [
            {"role": "user", "content": user_message},
            {"role": "assistant", "content": assistant_reply},
        ],
        ensure_ascii=False,
    )
    limit = max(2, int(max_history))
    try:
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    """
                    INSERT INTO public.tbl_chatbotcontext
                        (session_id, conversation_history, status)
                    VALUES ($1, '[]'::jsonb, 'active')
                    ON CONFLICT (session_id) DO NOTHING
                    """,
                    clean_session,
                )
                await conn.execute(
                    """
                    UPDATE public.tbl_chatbotcontext AS context
                    SET conversation_history = (
                        SELECT COALESCE(
                            jsonb_agg(history_item.value ORDER BY history_item.ordinal),
                            '[]'::jsonb
                        )
                        FROM jsonb_array_elements(
                            context.conversation_history || $2::jsonb
                        ) WITH ORDINALITY AS history_item(value, ordinal)
                        WHERE history_item.ordinal >
                            jsonb_array_length(
                                context.conversation_history || $2::jsonb
                            ) - $3
                    ),
                    updated_at = NOW()
                    WHERE context.session_id = $1
                    """,
                    clean_session,
                    messages,
                    limit,
                )
    except Exception as exc:
        logger.warning("Could not append chatbot context (%s)", type(exc).__name__)


async def get_template_response(
    intent_key: str, language_code: str = "vi"
) -> Optional[str]:
    pool = await get_db_pool()
    if pool is None:
        return None
    clean_intent = str(intent_key or "").strip().upper()
    clean_language = str(language_code or "vi").strip().lower()
    try:
        async with pool.acquire() as conn:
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
    except Exception as exc:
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
    pool = await get_db_pool()
    if pool is None:
        return None
    event_id = uuid.uuid4()
    try:
        async with pool.acquire() as conn:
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
