import asyncio
import json
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from db import (
    append_conversation_history,
    close_db_pool,
    get_db_pool,
    get_or_create_context,
    get_template_response,
    log_analytics,
)


async def run_integration_test() -> None:
    pool = await get_db_pool()
    if pool is None:
        raise RuntimeError(
            "PostgreSQL is not configured or unavailable. Check root or ai-service .env."
        )

    test_id = uuid.uuid4().hex
    session_id = f"chatbot-db-integration-{test_id}"
    intent_key = f"INTEGRATION.TEST.{test_id.upper()}"

    try:
        context = await get_or_create_context(session_id, user_id="integration-test")
        if context["session_id"] != session_id or context["status"] != "active":
            raise AssertionError("Session context was not created correctly")

        await append_conversation_history(
            session_id,
            "integration test user message",
            "integration test assistant reply",
        )

        async with pool.acquire() as conn:
            history_row = await conn.fetchrow(
                """
                SELECT conversation_history
                FROM public.tbl_chatbotcontext
                WHERE session_id = $1
                """,
                session_id,
            )
            if history_row is None:
                raise AssertionError("Conversation context was not persisted")
            history = history_row["conversation_history"]
            if isinstance(history, str):
                history = json.loads(history)
            expected_messages = [
                {"role": "user", "content": "integration test user message"},
                {"role": "assistant", "content": "integration test assistant reply"},
            ]
            if history[-2:] != expected_messages:
                raise AssertionError("Persisted conversation history did not match")

            await conn.execute(
                """
                INSERT INTO public.tbl_chatbotresponses
                    (intent_key, language_code, template_text)
                VALUES
                    ($1, 'en', 'English integration template'),
                    ($1, 'vi', 'Vietnamese integration template')
                """,
                intent_key,
            )

        for language, expected_template in (
            ("en", "English integration template"),
            ("vi", "Vietnamese integration template"),
        ):
            template = await get_template_response(intent_key, language)
            if template != expected_template:
                raise AssertionError(
                    f"Localized response template lookup failed for {language}"
                )

        event_id = await log_analytics(
            session_id,
            intent_key,
            1,
            llm_fallback_used=False,
        )
        if event_id is None:
            raise AssertionError("Analytics event was not written")

        async with pool.acquire() as conn:
            analytics_row = await conn.fetchrow(
                """
                SELECT event_id, session_id, intent_detected
                FROM public.tbl_chatbotanalytics
                WHERE event_id = $1::uuid
                """,
                event_id,
            )
            if analytics_row is None or analytics_row["session_id"] != session_id:
                raise AssertionError("Analytics event verification failed")
            if analytics_row["intent_detected"] != intent_key:
                raise AssertionError("Analytics intent verification failed")

        print(
            "PostgreSQL integration passed: session creation, conversation history, "
            "localized template lookup, and analytics insert."
        )
    finally:
        async with pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute(
                    "DELETE FROM public.tbl_chatbotanalytics WHERE session_id = $1",
                    session_id,
                )
                await conn.execute(
                    "DELETE FROM public.tbl_chatbotcontext WHERE session_id = $1",
                    session_id,
                )
                await conn.execute(
                    """
                    DELETE FROM public.tbl_chatbotresponses
                    WHERE intent_key = $1
                    """,
                    intent_key,
                )
        await close_db_pool()


if __name__ == "__main__":
    asyncio.run(run_integration_test())
