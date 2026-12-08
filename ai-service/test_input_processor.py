import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from memory.chat_history import chat_memory


class InputProcessorTests(unittest.TestCase):
    def setUp(self):
        self.sessions = {
            "input-processor-a",
            "input-processor-b",
            "input-processor-history",
            "input-processor-follow-up",
        }
        for session_id in self.sessions:
            chat_memory.sessions.pop(session_id, None)

    def tearDown(self):
        for session_id in self.sessions:
            chat_memory.sessions.pop(session_id, None)

    def test_collapses_whitespace_without_overwriting_original_message(self):
        original = " \tTÌM   serum\r\ncho   da dầu  "
        processed = InputProcessor().process("input-processor-a", original)

        self.assertEqual(processed.original_message, original)
        self.assertEqual(processed.raw_message, original)
        self.assertEqual(processed.normalized_message, "tìm serum cho da dầu")
        self.assertEqual(processed.message, processed.normalized_message)
        self.assertEqual(processed.language, "vi")

    def test_expands_common_vietnamese_abbreviations_and_accentless_text(self):
        processed = InputProcessor().process(
            "input-processor-a",
            "da mih dau, co mun, tim sp phu hop ko?",
        )
        another = InputProcessor().process(
            "input-processor-a",
            "mih dùng serum dc không?",
        )

        self.assertEqual(
            processed.normalized_message,
            "da mình dau, co mun, tim sản phẩm phu hop không?",
        )
        self.assertEqual(another.normalized_message, "mình dùng serum được không?")
        self.assertEqual(processed.language, "vi")

    def test_preserves_brand_ingredient_amount_currency_and_percent(self):
        original = "The Ordinary Niacinamide 10% + Zinc 1% giá 299.000₫"
        processed = InputProcessor().process("input-processor-a", original)

        self.assertEqual(processed.original_message, original)
        self.assertEqual(
            processed.normalized_message,
            "the ordinary niacinamide 10% + zinc 1% giá 299.000₫",
        )
        self.assertIn("vitamin k", InputProcessor().process(
            "input-processor-a", "vitamin K"
        ).normalized_message)

    def test_contextual_k_abbreviation_is_expanded_but_ingredient_k_is_not(self):
        processor = InputProcessor()
        self.assertEqual(
            processor.process("input-processor-a", "dùng được k?").message,
            "dùng được không?",
        )
        self.assertEqual(
            processor.process("input-processor-a", "vitamin K").message,
            "vitamin k",
        )

    def test_empty_and_whitespace_messages_remain_empty(self):
        processor = InputProcessor()
        self.assertEqual(processor.process("input-processor-a", "").message, "")
        self.assertEqual(
            processor.process("input-processor-a", " \r\n\t ").message,
            "",
        )

    def test_history_is_ordered_limited_and_isolated_by_session(self):
        session_a = "input-processor-history"
        for index in range(12):
            role = "user" if index % 2 == 0 else "assistant"
            chat_memory.add_message(session_a, role, f"message-{index}")
        chat_memory.add_message("input-processor-b", "user", "other-session")

        processed_a = InputProcessor().process(session_a, "follow up")
        processed_b = InputProcessor().process("input-processor-b", "hello")

        self.assertEqual(len(processed_a.history), 10)
        self.assertEqual(
            [entry["content"] for entry in processed_a.history],
            [f"message-{index}" for index in range(2, 12)],
        )
        self.assertTrue(
            all(entry["role"] in {"user", "assistant"} for entry in processed_a.history)
        )
        self.assertEqual(
            processed_b.history,
            [{"role": "user", "content": "other-session"}],
        )

    def test_history_ignores_invalid_entries_without_reordering_valid_messages(self):
        chat_memory.sessions["input-processor-a"] = [
            {"role": "user", "content": "first"},
            {"role": "system", "content": "not forwarded"},
            {"role": "assistant", "content": "second"},
            {"role": "user", "content": "  "},
            "invalid entry",
        ]

        processed = InputProcessor().process("input-processor-a", "question")

        self.assertEqual(
            processed.history,
            [
                {"role": "user", "content": "first"},
                {"role": "assistant", "content": "second"},
            ],
        )

    def test_explicit_database_history_bypasses_ram_and_keeps_latest_ten(self):
        database_history = [
            {
                "role": "user" if index % 2 == 0 else "assistant",
                "content": f"database-{index}",
            }
            for index in range(12)
        ]
        with patch(
            "agents.input_processor.chat_memory.get_history",
            side_effect=AssertionError("RAM history must not be read"),
        ):
            processed = InputProcessor().process(
                "database-backed-session",
                "follow up",
                history=database_history,
            )

        self.assertEqual(
            [entry["content"] for entry in processed.history],
            [f"database-{index}" for index in range(2, 12)],
        )
        self.assertTrue(processed.context["has_assistant_context"])

    def test_follow_up_context_is_flagged_without_resolving_product_names(self):
        session_id = "input-processor-follow-up"
        chat_memory.add_message(session_id, "user", "Tìm serum cho da dầu")
        chat_memory.add_message(session_id, "assistant", "Bạn có thể xem các lựa chọn.")

        processed = InputProcessor().process(
            session_id,
            "Loại thứ hai có hợp da nhạy cảm không?",
        )

        self.assertTrue(processed.context["follow_up_candidate"])
        self.assertTrue(processed.context["has_assistant_context"])
        self.assertEqual(
            processed.normalized_message,
            "loại thứ hai có hợp da nhạy cảm không?",
        )
        self.assertNotIn("product_name", processed.context)

    def test_context_dependent_question_without_history_is_clarified(self):
        processed = InputProcessor().process(
            "input-processor-a",
            "Có loại nào rẻ hơn không?",
        )
        intent_result = {"intent": "PRODUCT.SEARCH", "entities": {}}
        plan = Orchestrator().orchestrate(
            intent_result,
            processed.message,
            context=processed.context,
        )

        self.assertTrue(processed.context["follow_up_candidate"])
        self.assertFalse(processed.context["has_assistant_context"])
        self.assertEqual(processed.message, "có loại nào rẻ hơn không?")
        self.assertTrue(plan["requires_clarification"])
        self.assertEqual(plan["response_mode"], "clarification")

    def test_input_remains_compatible_with_classifier_and_orchestrator(self):
        processed = InputProcessor().process(
            "input-processor-a",
            "Tìm serum niacinamide dưới 300k",
        )
        with patch(
            "agents.intent_classifier._llm_fallback_intent",
            new_callable=AsyncMock,
            return_value={"intent": "PRODUCT.SEARCH", "confidence": 0.8},
        ):
            result = asyncio.run(IntentClassifier().run(processed))

        plan = Orchestrator().orchestrate(
            result.to_dict(),
            processed.message,
            context=processed.context,
        )

        self.assertEqual(result.intent, "PRODUCT.SEARCH")
        self.assertEqual(result.entities["ingredient"], "niacinamide")
        self.assertEqual(plan["action"], "search_products")
        self.assertEqual(plan["tool_args"]["query"], processed.message)


if __name__ == "__main__":
    unittest.main()
