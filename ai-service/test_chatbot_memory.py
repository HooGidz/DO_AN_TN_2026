import asyncio
import copy
import json
import os
import unittest
from unittest.mock import AsyncMock, patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"

import db


class _Transaction:
    def __init__(self, connection):
        self.connection = connection

    async def __aenter__(self):
        await self.connection.pool.lock.acquire()
        self.connection.in_transaction = True

    async def __aexit__(self, exc_type, exc_value, traceback):
        self.connection.in_transaction = False
        self.connection.pool.lock.release()


class _ConnectionContext:
    def __init__(self, pool):
        self.pool = pool
        self.connection = _FakeConnection(pool)

    async def __aenter__(self):
        if self.pool.fail_acquire:
            raise TimeoutError("simulated acquire timeout")
        return self.connection

    async def __aexit__(self, exc_type, exc_value, traceback):
        return False


class _FakeConnection:
    def __init__(self, pool):
        self.pool = pool
        self.in_transaction = False

    def transaction(self):
        return _Transaction(self)

    async def fetchrow(self, query, *params):
        if not self.in_transaction:
            raise AssertionError("Context reads and inserts must be transactional")
        normalized_query = " ".join(query.split())
        if normalized_query.startswith("INSERT INTO public.tbl_chatbotcontext"):
            if "ON CONFLICT (session_id) DO NOTHING" not in normalized_query:
                raise AssertionError("Context insert must not replace an owner")
            if "VALUES ($1, $2, '[]'::jsonb, 'active')" not in normalized_query:
                raise AssertionError("New contexts must initialize active JSON history")
            session_id, user_id = params
            if session_id in self.pool.rows:
                return None
            row = {
                "session_id": session_id,
                "user_id": user_id,
                "conversation_history": "[]",
                "status": "active",
            }
            self.pool.rows[session_id] = row
            return copy.deepcopy(row)

        if "FOR UPDATE" in normalized_query:
            self.assert_owner_predicate(normalized_query)
            session_id, user_id = params
            row = self.pool.rows.get(session_id)
            if row is None or row["user_id"] != user_id:
                return None
            return {"conversation_history": copy.deepcopy(row["conversation_history"])}

        if normalized_query.startswith("SELECT session_id, user_id"):
            self.assert_owner_predicate(normalized_query)
            session_id, user_id = params
            row = self.pool.rows.get(session_id)
            if row is None or row["user_id"] != user_id:
                return None
            return copy.deepcopy(row)

        raise AssertionError(f"Unexpected fetchrow SQL: {normalized_query}")

    async def execute(self, query, *params):
        if not self.in_transaction:
            raise AssertionError("Context writes must be transactional")
        normalized_query = " ".join(query.split())
        self.assert_owner_predicate(normalized_query)
        if (
            "SET conversation_history = $3::jsonb" not in normalized_query
            or "updated_at = NOW()" not in normalized_query
        ):
            raise AssertionError("History updates must refresh JSONB and updated_at")
        if self.pool.fail_update:
            raise OSError("simulated write failure")
        session_id, user_id, serialized_history = params
        row = self.pool.rows.get(session_id)
        if row is None or row["user_id"] != user_id:
            return "UPDATE 0"
        row["conversation_history"] = serialized_history
        row["updated_at"] = "updated"
        return "UPDATE 1"

    @staticmethod
    def assert_owner_predicate(query):
        if "WHERE session_id = $1 AND user_id = $2" not in query:
            raise AssertionError("Session queries must enforce ownership")


class _FakePool:
    def __init__(self):
        self.rows = {}
        self.lock = asyncio.Lock()
        self.fail_update = False
        self.fail_acquire = False
        self.acquire_timeouts = []

    def acquire(self, timeout=None):
        self.acquire_timeouts.append(timeout)
        return _ConnectionContext(self)


class PostgreSQLMemoryTests(unittest.TestCase):
    def setUp(self):
        self.pool = _FakePool()
        self.pool_patch = patch.object(
            db,
            "get_db_pool",
            new_callable=AsyncMock,
            return_value=self.pool,
        )
        self.pool_patch.start()
        self.addCleanup(self.pool_patch.stop)

    def test_creates_context_with_verified_text_owner_and_empty_json_history(self):
        context = asyncio.run(
            db.get_or_create_context("account:25:session:session-a", "25")
        )

        self.assertEqual(context["user_id"], "25")
        self.assertEqual(context["conversation_history"], [])
        self.assertEqual(context["status"], "active")

    def test_owner_can_read_but_another_user_cannot(self):
        asyncio.run(db.get_or_create_context("account:25:session:session-a", "25"))
        self.pool.rows["account:25:session:session-a"]["conversation_history"] = (
            '[{"role":"user","content":"private"}]'
        )

        owned = asyncio.run(
            db.get_or_create_context("account:25:session:session-a", "25")
        )
        self.assertEqual(
            owned["conversation_history"],
            [{"role": "user", "content": "private"}],
        )
        with self.assertRaises(db.ContextOwnershipError):
            asyncio.run(
                db.get_or_create_context("account:25:session:session-a", "26")
            )

    def test_other_user_cannot_append_to_session(self):
        session_id = "account:25:session:session-a"
        asyncio.run(db.get_or_create_context(session_id, "25"))
        before = copy.deepcopy(self.pool.rows[session_id])

        with self.assertRaises(db.ContextOwnershipError):
            asyncio.run(
                db.append_conversation_history(
                    session_id,
                    "26",
                    "unauthorized",
                    "must not be saved",
                )
            )

        self.assertEqual(self.pool.rows[session_id], before)

    def test_ownerless_context_is_not_adopted(self):
        session_id = "account:25:session:ownerless"
        self.pool.rows[session_id] = {
            "session_id": session_id,
            "user_id": None,
            "conversation_history": "[]",
            "status": "active",
        }

        with self.assertRaises(db.ContextOwnershipError):
            asyncio.run(db.get_or_create_context(session_id, "25"))

        self.assertIsNone(self.pool.rows[session_id]["user_id"])

    def test_null_jsonb_history_is_read_as_empty_and_appended_atomically(self):
        session_id = "account:25:session:null-history"
        self.pool.rows[session_id] = {
            "session_id": session_id,
            "user_id": "25",
            "conversation_history": None,
            "status": "active",
        }
        context = asyncio.run(db.get_or_create_context(session_id, "25"))
        self.assertEqual(context["conversation_history"], [])

        asyncio.run(
            db.append_conversation_history(session_id, "25", "hello", "hi")
        )
        saved = json.loads(self.pool.rows[session_id]["conversation_history"])
        self.assertTrue(all(message.get("timestamp") for message in saved))
        self.assertEqual(
            [{key: value for key, value in message.items() if key != "timestamp"} for message in saved],
            [
                {"role": "user", "content": "hello"},
                {"role": "assistant", "content": "hi"},
            ],
        )
        reloaded_context = asyncio.run(db.get_or_create_context(session_id, "25"))
        self.assertEqual(
            reloaded_context["conversation_history"],
            saved,
        )
        self.assertEqual(self.pool.rows[session_id]["updated_at"], "updated")

    def test_append_preserves_order_and_caps_storage_at_twenty_messages(self):
        session_id = "account:25:session:bounded"
        old_history = [
            {
                "role": "user" if index % 2 == 0 else "assistant",
                "content": f"old-{index}",
            }
            for index in range(20)
        ]
        self.pool.rows[session_id] = {
            "session_id": session_id,
            "user_id": "25",
            "conversation_history": json.dumps(old_history),
            "status": "active",
        }

        asyncio.run(
            db.append_conversation_history(session_id, "25", "new user", "new reply")
        )
        saved = json.loads(self.pool.rows[session_id]["conversation_history"])

        self.assertEqual(len(saved), 20)
        self.assertEqual(saved[0]["content"], "old-2")
        self.assertEqual(
            [{key: value for key, value in message.items() if key != "timestamp"} for message in saved[-2:]],
            [
                {"role": "user", "content": "new user"},
                {"role": "assistant", "content": "new reply"},
            ],
        )

    def test_timestamps_survive_reload_and_subsequent_append(self):
        session_id = "account:25:session:timestamps"
        asyncio.run(db.get_or_create_context(session_id, "25"))
        first_time = "2026-12-10T02:00:00+00:00"
        asyncio.run(db.append_conversation_history(session_id, "25", "hello", "hi", first_time))
        first = asyncio.run(db.get_or_create_context(session_id, "25"))["conversation_history"]
        self.assertEqual(first[0]["timestamp"], first_time)
        self.assertIn("timestamp", first[1])
        asyncio.run(db.append_conversation_history(session_id, "25", "next", "reply"))
        history = asyncio.run(db.get_or_create_context(session_id, "25"))["conversation_history"]
        self.assertEqual(history[:2], first)

    def test_concurrent_appends_do_not_lose_either_message_pair(self):
        session_id = "account:25:session:concurrent"
        asyncio.run(db.get_or_create_context(session_id, "25"))

        async def append_pair(user_message, assistant_message):
            await db.append_conversation_history(
                session_id,
                "25",
                user_message,
                assistant_message,
            )

        async def run_concurrent_appends():
            await asyncio.gather(
                append_pair("user-a", "assistant-a"),
                append_pair("user-b", "assistant-b"),
            )

        asyncio.run(run_concurrent_appends())
        saved = json.loads(self.pool.rows[session_id]["conversation_history"])
        self.assertEqual(
            len(saved),
            4,
        )
        self.assertIn(
            [{key: value for key, value in message.items() if key != "timestamp"} for message in saved],
            [
                [
                    {"role": "user", "content": "user-a"},
                    {"role": "assistant", "content": "assistant-a"},
                    {"role": "user", "content": "user-b"},
                    {"role": "assistant", "content": "assistant-b"},
                ],
                [
                    {"role": "user", "content": "user-b"},
                    {"role": "assistant", "content": "assistant-b"},
                    {"role": "user", "content": "user-a"},
                    {"role": "assistant", "content": "assistant-a"},
                ],
            ],
        )

    def test_invalid_or_default_session_and_missing_user_are_rejected(self):
        for session_id in ("", "default_session", "DEFAULT_SESSION"):
            with self.subTest(session_id=session_id), self.assertRaises(ValueError):
                asyncio.run(db.get_or_create_context(session_id, "25"))
        with self.assertRaises(ValueError):
            asyncio.run(
                db.get_or_create_context("account:25:session:s", " ")
            )

    def test_invalid_jsonb_shape_is_not_silently_discarded(self):
        session_id = "account:25:session:invalid-history"
        self.pool.rows[session_id] = {
            "session_id": session_id,
            "user_id": "25",
            "conversation_history": '{"role":"user"}',
            "status": "active",
        }

        with self.assertRaises(db.InvalidConversationHistoryError):
            asyncio.run(db.get_or_create_context(session_id, "25"))

    def test_write_database_error_is_reported(self):
        session_id = "account:25:session:write-error"
        asyncio.run(db.get_or_create_context(session_id, "25"))
        self.pool.fail_update = True

        with self.assertRaises(db.DatabaseUnavailableError):
            asyncio.run(
                db.append_conversation_history(session_id, "25", "hello", "reply")
            )

    def test_database_acquire_uses_a_bounded_timeout(self):
        session_id = "account:25:session:acquire-timeout"
        asyncio.run(db.get_or_create_context(session_id, "25"))
        asyncio.run(
            db.append_conversation_history(session_id, "25", "hello", "reply")
        )

        self.assertEqual(
            self.pool.acquire_timeouts,
            [
                db.DB_ACQUIRE_TIMEOUT_SECONDS,
                db.DB_ACQUIRE_TIMEOUT_SECONDS,
            ],
        )

    def test_database_acquire_timeout_is_reported_as_unavailable(self):
        self.pool.fail_acquire = True

        with self.assertRaises(db.DatabaseUnavailableError):
            asyncio.run(
                db.get_or_create_context(
                    "account:25:session:acquire-failure",
                    "25",
                )
            )

    def test_pool_close_terminates_after_graceful_close_timeout(self):
        class HangingPool:
            _closed = False
            terminated = False

            async def close(self):
                await asyncio.Event().wait()

            def terminate(self):
                self.terminated = True

        pool = HangingPool()
        with patch.object(db, "_pool", pool), patch.object(
            db,
            "DB_CLOSE_TIMEOUT_SECONDS",
            0.001,
        ), self.assertLogs("ai_service.db", level="WARNING"):
            asyncio.run(db.close_db_pool())
            self.assertTrue(pool.terminated)
            self.assertIsNone(db._pool)


if __name__ == "__main__":
    unittest.main()
