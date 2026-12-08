import asyncio
import json
import os
import re
import sys
import uuid
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import unquote, urlsplit
from unittest.mock import AsyncMock, patch


TEST_DATABASE_ENV = "CHATBOT_TEST_DATABASE_URL"
TEST_DATABASE_PREFIX = "g32_test_"


class HarnessConfigurationError(RuntimeError):
    pass


class SchemaMismatchError(RuntimeError):
    pass


def _configure_test_database():
    os.environ["PYTHON_DOTENV_DISABLED"] = "1"
    test_url = os.environ.get(TEST_DATABASE_ENV)
    if not test_url:
        raise HarnessConfigurationError(
            "CHATBOT_TEST_DATABASE_URL is not set. No database connection was attempted. "
            "Configure it to a dedicated test database whose name begins with g32_test_."
        )

    try:
        parsed_url = urlsplit(test_url)
        database_name = unquote(parsed_url.path.lstrip("/"))
        parsed_url.port
    except ValueError:
        raise HarnessConfigurationError(
            "CHATBOT_TEST_DATABASE_URL is invalid. No database connection was attempted."
        ) from None

    if (
        parsed_url.scheme not in {"postgres", "postgresql"}
        or not parsed_url.hostname
        or not re.fullmatch(r"g32_test_[A-Za-z0-9_]+", database_name)
    ):
        raise HarnessConfigurationError(
            "The test URL must target a database named g32_test_<name>. "
            "No database connection was attempted."
        )

    if "db" in sys.modules or "main" in sys.modules:
        raise HarnessConfigurationError(
            "Run this harness in a fresh Python process to prevent reuse of another DB configuration."
        )

    os.environ["DATABASE_URL"] = test_url
    for variable in ("DB_USER", "DB_PASSWORD", "DB_HOST", "DB_PORT", "DB_NAME"):
        os.environ.pop(variable, None)
    os.environ["GROQ_API_KEY"] = ""
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

    import db
    import main

    db.DATABASE_URL = test_url
    db.DB_USER = None
    db.DB_PASSWORD = None
    db.DB_HOST = None
    db.DB_NAME = None
    return db, main, test_url, database_name


def _check(condition, message):
    if not condition:
        raise AssertionError(message)


def _decode_jsonb(value):
    if isinstance(value, str):
        return json.loads(value)
    return value


async def _verify_database_target(db, expected_database_name):
    pool = await db.get_db_pool()
    async with pool.acquire() as conn:
        actual_database_name = await conn.fetchval("SELECT current_database()")
    if (
        actual_database_name != expected_database_name
        or not actual_database_name.startswith(TEST_DATABASE_PREFIX)
    ):
        raise HarnessConfigurationError(
            "The PostgreSQL server did not select the configured test database. "
            "No test writes were attempted."
        )
    return pool


async def _verify_context_schema(pool):
    expected_columns = {
        "session_id": ("text", "NO"),
        "user_id": ("text", "YES"),
        "conversation_history": ("jsonb", "YES"),
        "status": ("text", "YES"),
        "created_at": ("timestamp without time zone", "YES"),
        "updated_at": ("timestamp without time zone", "YES"),
    }
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'tbl_chatbotcontext'
            """
        )
        actual_columns = {row["column_name"]: row for row in rows}
        if set(actual_columns) != set(expected_columns):
            raise SchemaMismatchError(
                "public.tbl_chatbotcontext is missing or differs from the expected "
                "six-column schema; no test writes or schema changes were attempted."
            )

        for column_name, (data_type, nullable) in expected_columns.items():
            row = actual_columns[column_name]
            if row["data_type"] != data_type or row["is_nullable"] != nullable:
                raise SchemaMismatchError(
                    "public.tbl_chatbotcontext column definitions do not match "
                    "the expected schema; no test writes were attempted."
                )

        if (
            not actual_columns["status"]["column_default"]
            or "active" not in actual_columns["status"]["column_default"].lower()
            or not actual_columns["created_at"]["column_default"]
            or not actual_columns["updated_at"]["column_default"]
        ):
            raise SchemaMismatchError(
                "public.tbl_chatbotcontext defaults do not match the expected schema; "
                "no test writes were attempted."
            )

        primary_key = await conn.fetchrow(
            """
            SELECT array_agg(attribute.attname ORDER BY key_column.ordinality) AS columns
            FROM pg_constraint AS constraint_info
            CROSS JOIN LATERAL
                unnest(constraint_info.conkey) WITH ORDINALITY
                AS key_column(attnum, ordinality)
            JOIN pg_attribute AS attribute
              ON attribute.attrelid = constraint_info.conrelid
             AND attribute.attnum = key_column.attnum
            WHERE constraint_info.conrelid =
                  'public.tbl_chatbotcontext'::regclass
              AND constraint_info.contype = 'p'
            GROUP BY constraint_info.oid
            """
        )
        if primary_key is None or primary_key["columns"] != ["session_id"]:
            raise SchemaMismatchError(
                "public.tbl_chatbotcontext primary key is not session_id; "
                "no test writes were attempted."
            )


async def _read_owned_context(db, session_id, user_id):
    pool = await db.get_db_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT session_id, user_id, status, conversation_history,
                   jsonb_typeof(conversation_history) AS history_type,
                   created_at, updated_at
            FROM public.tbl_chatbotcontext
            WHERE session_id = $1 AND user_id = $2
            """,
            session_id,
            user_id,
        )
    if row is None:
        raise AssertionError("Owned context was not found")
    result = dict(row)
    result["conversation_history"] = _decode_jsonb(result["conversation_history"])
    return result


async def _run_integration_suite():
    db, main, test_url, database_name = _configure_test_database()
    del test_url
    test_session_ids = set()
    failures = []

    def new_session(label):
        session_id = f"{TEST_DATABASE_PREFIX}{label}_{uuid.uuid4().hex}"
        test_session_ids.add(session_id)
        return session_id

    def track_session(session_id):
        test_session_ids.add(session_id)
        return session_id

    async def verify_target():
        return await _verify_database_target(db, database_name)

    async def test_a_create_context():
        session_id = new_session("create")
        user_id = "g32_test_user_a"
        context = await db.get_or_create_context(session_id, user_id)
        _check(context["session_id"] == session_id, "session_id mismatch")
        _check(context["user_id"] == user_id, "user_id mismatch")
        _check(context["status"] == "active", "status is not active")
        _check(context["conversation_history"] == [], "new history is not empty")

        stored = await _read_owned_context(db, session_id, user_id)
        _check(stored["history_type"] == "array", "JSONB history is not an array")
        _check(stored["conversation_history"] == [], "empty history did not persist")
        _check(stored["created_at"] is not None, "created_at default was not applied")
        _check(stored["updated_at"] is not None, "updated_at default was not applied")

    async def test_b_append_history():
        session_id = new_session("append")
        user_id = "g32_test_user_a"
        await db.get_or_create_context(session_id, user_id)
        await db.append_conversation_history(
            session_id,
            user_id,
            "test user message",
            "test assistant reply",
        )
        stored = await _read_owned_context(db, session_id, user_id)
        _check(stored["history_type"] == "array", "JSONB value is not an array")
        _check(
            stored["conversation_history"]
            == [
                {"role": "user", "content": "test user message"},
                {"role": "assistant", "content": "test assistant reply"},
            ],
            "appended role/content order did not persist",
        )

    async def test_c_pool_restart_persistence():
        session_id = new_session("persist")
        user_id = "g32_test_user_a"
        await db.get_or_create_context(session_id, user_id)
        await db.append_conversation_history(session_id, user_id, "persist user", "persist reply")
        previous_pool = await db.get_db_pool()
        await db.close_db_pool()

        new_pool = await verify_target()
        _check(new_pool is not previous_pool, "database pool was not recreated")
        stored = await _read_owned_context(db, session_id, user_id)
        _check(
            stored["conversation_history"]
            == [
                {"role": "user", "content": "persist user"},
                {"role": "assistant", "content": "persist reply"},
            ],
            "history did not survive pool recreation",
        )

    async def test_d_ownership_and_ownerless_context():
        session_id = new_session("ownership")
        await db.get_or_create_context(session_id, "g32_test_user_a")
        await db.append_conversation_history(
            session_id,
            "g32_test_user_a",
            "private user message",
            "private assistant reply",
        )
        try:
            await db.get_or_create_context(session_id, "g32_test_user_b")
        except db.ContextOwnershipError:
            pass
        else:
            raise AssertionError("user B read user A's session")

        try:
            await db.append_conversation_history(
                session_id,
                "g32_test_user_b",
                "unauthorized message",
                "unauthorized reply",
            )
        except db.ContextOwnershipError:
            pass
        else:
            raise AssertionError("user B appended to user A's session")

        stored = await _read_owned_context(db, session_id, "g32_test_user_a")
        _check(
            len(stored["conversation_history"]) == 2,
            "rejected access changed user A's history",
        )

        ownerless_session = new_session("ownerless")
        pool = await db.get_db_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO public.tbl_chatbotcontext
                    (session_id, user_id, conversation_history, status)
                VALUES ($1, NULL, NULL, 'active')
                """,
                ownerless_session,
            )
        try:
            await db.get_or_create_context(ownerless_session, "g32_test_user_a")
        except db.ContextOwnershipError:
            pass
        else:
            raise AssertionError("ownerless context was adopted")

        async with pool.acquire() as conn:
            ownerless_row = await conn.fetchrow(
                """
                SELECT user_id
                FROM public.tbl_chatbotcontext
                WHERE session_id = $1 AND user_id IS NULL
                """,
                ownerless_session,
            )
        _check(ownerless_row is not None, "ownerless row was changed")

    async def test_e_canonical_session_isolation():
        client_session_id = f"session_test_123_{uuid.uuid4().hex}"
        session_a = track_session(
            main._canonical_session_id("7001", client_session_id)
        )
        session_b = track_session(
            main._canonical_session_id("7002", client_session_id)
        )
        _check(session_a != session_b, "canonical sessions are not account-scoped")
        await db.get_or_create_context(session_a, "7001")
        await db.append_conversation_history(
            session_a, "7001", "A private message", "A private reply"
        )
        await db.get_or_create_context(session_b, "7002")

        try:
            await db.get_or_create_context(session_a, "7002")
        except db.ContextOwnershipError:
            pass
        else:
            raise AssertionError("user B accessed user A's canonical session")
        stored_a = await _read_owned_context(db, session_a, "7001")
        stored_b = await _read_owned_context(db, session_b, "7002")
        _check(len(stored_a["conversation_history"]) == 2, "user A history changed")
        _check(stored_b["conversation_history"] == [], "user B received user A history")

    async def test_f_jsonb_null():
        session_id = new_session("jsonb_null")
        user_id = "g32_test_user_a"
        pool = await db.get_db_pool()
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO public.tbl_chatbotcontext
                    (session_id, user_id, conversation_history, status)
                VALUES ($1, $2, NULL, 'active')
                """,
                session_id,
                user_id,
            )
        await db.append_conversation_history(
            session_id, user_id, "null user", "null assistant"
        )
        stored = await _read_owned_context(db, session_id, user_id)
        _check(stored["history_type"] == "array", "NULL did not become a JSON array")
        _check(
            stored["conversation_history"]
            == [
                {"role": "user", "content": "null user"},
                {"role": "assistant", "content": "null assistant"},
            ],
            "append after JSONB NULL lost or reordered a message",
        )

    async def test_g_retention_and_input_processor_limit():
        session_id = new_session("retention")
        user_id = "g32_test_user_a"
        await db.get_or_create_context(session_id, user_id)
        for index in range(11):
            await db.append_conversation_history(
                session_id,
                user_id,
                f"user-{index}",
                f"assistant-{index}",
            )
        stored = await _read_owned_context(db, session_id, user_id)
        history = stored["conversation_history"]
        _check(len(history) == 20, "database history is not capped at 20 messages")
        expected = []
        for index in range(1, 11):
            expected.extend(
                [
                    {"role": "user", "content": f"user-{index}"},
                    {"role": "assistant", "content": f"assistant-{index}"},
                ]
            )
        _check(history == expected, "retained message order is incorrect")

        from agents.input_processor import InputProcessor

        processed = InputProcessor().process(
            session_id,
            "follow up",
            history=history,
        )
        _check(len(processed.history) == 10, "InputProcessor history exceeds 10")
        _check(
            processed.history == history[-10:],
            "InputProcessor did not receive the latest 10 messages",
        )

    async def test_h_concurrent_append():
        session_id = new_session("concurrent")
        user_id = "g32_test_user_a"
        await db.get_or_create_context(session_id, user_id)
        expected_pairs = {
            (f"user-{index}", f"assistant-{index}") for index in range(8)
        }

        await asyncio.gather(
            *(
                db.append_conversation_history(
                    session_id,
                    user_id,
                    f"user-{index}",
                    f"assistant-{index}",
                )
                for index in range(8)
            )
        )
        stored = await _read_owned_context(db, session_id, user_id)
        history = stored["conversation_history"]
        _check(stored["history_type"] == "array", "concurrent JSONB is not an array")
        _check(len(history) == 16, "concurrent appends lost a message")
        actual_pairs = []
        for index in range(0, len(history), 2):
            user_message, assistant_message = history[index : index + 2]
            _check(user_message["role"] == "user", "concurrent pair has wrong user role")
            _check(
                assistant_message["role"] == "assistant",
                "concurrent pair has wrong assistant role",
            )
            actual_pairs.append((user_message["content"], assistant_message["content"]))
        _check(set(actual_pairs) == expected_pairs, "concurrent append duplicated or lost data")
        _check(len(actual_pairs) == len(set(actual_pairs)), "duplicate pairs were stored")

    async def test_endpoint_follow_up_reads_persisted_history():
        client_session_id = f"session_test_endpoint_{uuid.uuid4().hex}"
        session_id = track_session(
            main._canonical_session_id("7701", client_session_id)
        )
        observed_histories = []
        processed_inputs = []
        original_process = main.input_processor.process

        def capture_input(*args, **kwargs):
            processed = original_process(*args, **kwargs)
            processed_inputs.append(processed)
            return processed

        async def generate_reply(**kwargs):
            observed_histories.append(kwargs["history"])
            return f"reply-{len(observed_histories)}", []

        intent_result = SimpleNamespace(
            intent="GREETING",
            to_dict=lambda: {
                "intent": "GREETING",
                "confidence": 1.0,
                "entities": {},
                "secondary_intents": [],
            },
        )
        with patch.object(
            main,
            "_is_trusted_chat_request",
            return_value=True,
        ), patch.object(
            main.input_processor,
            "process",
            side_effect=capture_input,
        ), patch.object(
            main.intent_classifier,
            "run",
            new_callable=AsyncMock,
            return_value=intent_result,
        ), patch.object(
            main.orchestrator,
            "orchestrate",
            return_value={"intent": "GREETING", "response_mode": "llm_fallback"},
        ), patch.object(
            main.executor,
            "execute",
            return_value={"status": "success", "data": None},
        ), patch.object(
            main.response_generator,
            "generate",
            new_callable=AsyncMock,
            side_effect=generate_reply,
        ):
            first = await main.chat_endpoint(
                main.ChatRequest(session_id=client_session_id, message="hello"),
                internal_secret="test-only",
                verified_user_id="7701",
            )
            second = await main.chat_endpoint(
                main.ChatRequest(
                    session_id=client_session_id,
                    message="Loại này thế nào?",
                ),
                internal_secret="test-only",
                verified_user_id="7701",
            )

        _check(first["success"] and second["success"], "endpoint returned a failure")
        _check(
            set(first) == {"success", "reply", "intent", "quick_replies"},
            "endpoint response contract changed",
        )
        _check(observed_histories[0] == [], "new endpoint session was not empty")
        _check(
            observed_histories[1]
            == [
                {"role": "user", "content": "hello"},
                {"role": "assistant", "content": "reply-1"},
            ],
            "follow-up did not receive history from PostgreSQL",
        )
        _check(
            processed_inputs[1].context["has_assistant_context"],
            "follow-up context was not derived from stored history",
        )

    async def test_i_database_unavailable_fails_closed():
        await db.close_db_pool()
        client_session_id = f"session_test_unavailable_{uuid.uuid4().hex}"
        track_session(main._canonical_session_id("8801", client_session_id))
        with patch.object(
            db.asyncpg,
            "create_pool",
            new_callable=AsyncMock,
            side_effect=OSError("test-only connection details must not escape"),
        ), patch.object(
            main,
            "_is_trusted_chat_request",
            return_value=True,
        ), patch.object(
            main.input_processor,
            "process",
        ) as process, patch.object(
            main.intent_classifier,
            "run",
            new_callable=AsyncMock,
        ) as classify:
            response = await main.chat_endpoint(
                main.ChatRequest(session_id=client_session_id, message="hello"),
                internal_secret="test-only",
                verified_user_id="8801",
            )

        _check(response.status_code == 503, "database error did not return HTTP 503")
        body = json.loads(response.body.decode("utf-8"))
        _check(body["success"] is False, "database error returned success")
        _check(
            set(body) == {"success", "reply", "intent", "quick_replies"},
            "database error response contract changed",
        )
        _check(
            "test-only connection details" not in response.body.decode("utf-8")
            and "postgresql" not in response.body.decode("utf-8").lower(),
            "database details leaked in endpoint response",
        )
        process.assert_not_called()
        classify.assert_not_awaited()

    cases = [
        ("A – create context", test_a_create_context),
        ("B – append history", test_b_append_history),
        ("C – pool restart persistence", test_c_pool_restart_persistence),
        ("D – ownership and ownerless context", test_d_ownership_and_ownerless_context),
        ("E – canonical session isolation", test_e_canonical_session_isolation),
        ("F – JSONB NULL", test_f_jsonb_null),
        ("G – retention and InputProcessor limit", test_g_retention_and_input_processor_limit),
        ("H – concurrent append", test_h_concurrent_append),
        ("Endpoint – authenticated follow-up", test_endpoint_follow_up_reads_persisted_history),
        ("I – database unavailable", test_i_database_unavailable_fails_closed),
    ]

    try:
        pool = await verify_target()
        await _verify_context_schema(pool)
        print(f"Verified isolated PostgreSQL test database: {database_name}")

        for name, test_case in cases:
            try:
                await verify_target()
                await test_case()
            except Exception as exc:
                failures.append(name)
                print(f"FAIL {name} ({type(exc).__name__})")
            else:
                print(f"PASS {name}")
    finally:
        if test_session_ids:
            try:
                pool = await verify_target()
                async with pool.acquire() as conn:
                    async with conn.transaction():
                        await conn.execute(
                            """
                            DELETE FROM public.tbl_chatbotcontext
                            WHERE session_id = ANY($1::text[])
                            """,
                            list(test_session_ids),
                        )
                print(f"Cleaned up {len(test_session_ids)} test session(s).")
            except Exception as exc:
                failures.append("cleanup")
                print(f"FAIL cleanup ({type(exc).__name__})")
        await db.close_db_pool()

    if failures:
        print(f"Integration suite failed: {len(failures)} case(s).")
        return 1
    print("All PostgreSQL context integration cases passed.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(_run_integration_suite()))
    except (HarnessConfigurationError, SchemaMismatchError) as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(2) from None
    except Exception as exc:
        print(
            f"Integration harness stopped safely ({type(exc).__name__}).",
            file=sys.stderr,
        )
        raise SystemExit(1) from None
