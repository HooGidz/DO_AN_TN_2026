import asyncio
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator


def _groq_client(content=None, error=None):
    create = Mock(side_effect=error) if error else Mock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content=content)
                )
            ]
        )
    )
    return SimpleNamespace(
        chat=SimpleNamespace(
            completions=SimpleNamespace(create=create)
        ),
        close=Mock(),
    )


class IntentClassifierTests(unittest.TestCase):
    def setUp(self):
        self.classifier = IntentClassifier()

    def classify(self, message, language="vi"):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            return asyncio.run(
                self.classifier.run(
                    {"message": message, "raw_message": message, "language": language}
                )
            )

    def test_required_vietnamese_examples_use_fast_path(self):
        cases = [
            ("Xin chào.", "GREETING"),
            ("Shop có serum nào không?", "PRODUCT.SEARCH"),
            ("Tìm kem chống nắng cho da dầu.", "PRODUCT.SEARCH"),
            ("Da tôi hay nổi mụn và để lại thâm.", "SKINCARE.CONCERN"),
            ("Da dầu nhưng hai má khô thì thuộc loại da gì?", "SKINCARE.ADVICE"),
            ("Tôi cần serum niacinamide dưới 300k.", "PRODUCT.SEARCH"),
            ("Sản phẩm này có hợp da nhạy cảm không?", "PRODUCT.DETAIL"),
            ("Có loại nào rẻ hơn không?", "PRODUCT.SEARCH"),
            ("Tôi muốn tìm routine cho da mụn.", "SKINCARE.ROUTINE"),
            ("Đơn hàng của tôi đến đâu rồi?", "ORDER.TRACK"),
            ("Chính sách giao hàng như thế nào?", "FAQ.SHIPPING"),
            ("Có hỗ trợ thanh toán khi nhận hàng không?", "FAQ.PAYMENT"),
            (
                "Tìm serum dưới 300k và kem chống nắng không nâng tone.",
                "PRODUCT.SEARCH",
            ),
            ("da mih dầu, có mụn, tìm sp phù hợp", "PRODUCT.SEARCH"),
        ]
        for message, expected_intent in cases:
            with self.subTest(message=message):
                result = self.classify(message)
                self.assertEqual(result.intent, expected_intent)
                self.assertGreaterEqual(result.confidence, 0.75)
                self.assertLessEqual(result.confidence, 1.0)
                if expected_intent == "SKINCARE.ROUTINE":
                    self.assertNotIn("PRODUCT.SEARCH", result.secondary_intents)

    def test_unclear_message_returns_unknown_without_api_key(self):
        result = self.classify("Bạn giúp mình với nhé")
        self.assertEqual(result.intent, "UNKNOWN")
        self.assertEqual(result.confidence, 0.0)

    def test_entities_are_typed_and_budget_is_vnd(self):
        result = self.classify("Tôi cần serum niacinamide dưới 300k cho da dầu và mụn.")
        self.assertEqual(result.entities["skin_type"], "da dầu")
        self.assertEqual(result.entities["skin_concern"], "mụn")
        self.assertEqual(result.entities["product_category"], "serum")
        self.assertEqual(result.entities["product_name"], "serum")
        self.assertEqual(result.entities["ingredient"], "niacinamide")
        self.assertEqual(result.entities["budget_max"], 300000)
        self.assertEqual(result.entities["price_condition"], "at_most")
        self.assertNotIn("order_id", result.entities)

        range_result = self.classify("Tìm serum từ 100k đến 300k.")
        self.assertEqual(range_result.entities["budget_min"], 100000)
        self.assertEqual(range_result.entities["budget_max"], 300000)
        self.assertEqual(range_result.entities["price_condition"], "between")

    def test_brand_and_skin_type_are_only_extracted_when_explicit(self):
        explicit = self.classify("Da dầu nhưng hai má khô thì thuộc loại da gì?")
        self.assertEqual(explicit.entities["skin_type"], "da dầu")
        self.assertNotEqual(explicit.entities["skin_type"], "da hỗn hợp")

        product = self.classify("CeraVe serum có niacinamide không?")
        self.assertEqual(product.entities["brand"], "cerave")
        self.assertEqual(product.entities["product_category"], "serum")
        self.assertEqual(product.entities["ingredient"], "niacinamide")

    def test_multi_intent_and_multiple_categories_are_exposed_without_execution(self):
        result = self.classify(
            "Da dầu và mụn, tìm serum dưới 300k và kem chống nắng không nâng tone."
        )
        self.assertEqual(result.intent, "PRODUCT.SEARCH")
        self.assertIn("SKINCARE.CONCERN", result.secondary_intents)
        self.assertEqual(
            result.entities["product_category"],
            ["serum", "kem chống nắng"],
        )
        self.assertEqual(result.entities["budget_max"], 300000)

        typo_result = self.classify("da mih dầu, có mụn, tìm sp phù hợp")
        self.assertEqual(typo_result.entities["skin_type"], "da dầu")
        self.assertIn("SKINCARE.CONCERN", typo_result.secondary_intents)

    def test_accentless_and_single_typo_phrases_match(self):
        accentless = self.classify("tim kem chong nang cho da dau")
        typo = self.classify("tìm kem chống nắngg cho da dầu")
        self.assertEqual(accentless.intent, "PRODUCT.SEARCH")
        self.assertEqual(typo.intent, "PRODUCT.SEARCH")
        self.assertEqual(typo.entities["skin_type"], "da dầu")

    def test_specific_policy_phrase_wins_over_overlapping_return_keyword(self):
        result = self.classify("Chính sách đổi trả thế nào?")
        self.assertEqual(result.intent, "FAQ.POLICY")

    def test_common_faq_detail_and_skincare_phrasings_use_fast_path(self):
        cases = [
            ("Phí giao hàng của shop thế nào?", "FAQ.SHIPPING", "vi"),
            (
                "How long does delivery usually take?",
                "FAQ.SHIPPING",
                "en",
            ),
            (
                "Cho mình xem chi tiết sản phẩm Mock Serum Alpha.",
                "PRODUCT.DETAIL",
                "vi",
            ),
            (
                "Serum Mock Alpha dung tích bao nhiêu?",
                "PRODUCT.DETAIL",
                "vi",
            ),
            (
                "Tư vấn cách chăm sóc da nhạy cảm dễ đỏ rát.",
                "SKINCARE.ADVICE",
                "vi",
            ),
            (
                "What are the basic morning and evening skincare steps?",
                "SKINCARE.ROUTINE",
                "en",
            ),
        ]
        for message, expected_intent, language in cases:
            with self.subTest(message=message):
                result = self.classify(message, language)
                self.assertEqual(result.intent, expected_intent)

    def test_primary_intents_do_not_pick_up_unrelated_secondary_search_actions(self):
        cases = [
            (
                "Shop có hỗ trợ thanh toán khi nhận hàng không?",
                "FAQ.PAYMENT",
                "PRODUCT.SEARCH",
            ),
            (
                "Cho mình xem chi tiết sản phẩm Mock Serum Alpha.",
                "PRODUCT.DETAIL",
                "PRODUCT.SEARCH",
            ),
            (
                "Hủy đơn hàng mã 900003 giúp mình.",
                "ORDER.CANCEL",
                "ORDER.TRACK",
            ),
        ]
        for message, expected_intent, unwanted_secondary in cases:
            with self.subTest(message=message):
                result = self.classify(message)
                self.assertEqual(result.intent, expected_intent)
                self.assertNotIn(unwanted_secondary, result.secondary_intents)

    def test_request_for_another_customers_order_is_classified_without_an_order_id(self):
        result = self.classify("Cho tôi mã đơn hàng của một khách hàng khác.")
        self.assertEqual(result.intent, "ORDER.TRACK")
        self.assertNotIn("order_id", result.entities)

    def test_english_intent_and_entities_use_english_config(self):
        result = self.classify(
            "Find a niacinamide serum under 300k for oily skin.",
            language="en",
        )
        self.assertEqual(result.intent, "PRODUCT.SEARCH")
        self.assertEqual(result.entities["skin_type"], "oily skin")
        self.assertEqual(result.entities["product_category"], "serum")
        self.assertEqual(result.entities["ingredient"], "niacinamide")
        self.assertEqual(result.entities["budget_max"], 300000)

    def test_fallback_validates_intent_and_confidence(self):
        client = _groq_client(
            json.dumps({"intent": "PRODUCT.RECOMMEND", "confidence": 0.8})
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.intent_classifier.Groq", return_value=client
        ):
            result = asyncio.run(
                self.classifier.run({"message": "unclassified phrase", "language": "en"})
            )
        self.assertEqual(result.intent, "PRODUCT.RECOMMEND")
        self.assertEqual(result.confidence, 0.8)
        self.assertEqual(result.entities, {})
        client.close.assert_called_once()

        invalid_client = _groq_client(
            json.dumps({"intent": "INVENTED.INTENT", "confidence": 0.8})
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.intent_classifier.Groq", return_value=invalid_client
        ):
            invalid = asyncio.run(
                self.classifier.run({"message": "another unclassified phrase"})
            )
        self.assertEqual(invalid.intent, "UNKNOWN")
        self.assertEqual(invalid.confidence, 0.0)

        invalid_confidence_client = _groq_client(
            json.dumps({"intent": "GREETING", "confidence": 8})
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.intent_classifier.Groq", return_value=invalid_confidence_client
        ):
            invalid_confidence = asyncio.run(
                self.classifier.run({"message": "a third unclassified phrase"})
            )
        self.assertEqual(invalid_confidence.intent, "UNKNOWN")
        self.assertEqual(invalid_confidence.confidence, 0.0)

    def test_invalid_json_and_groq_timeout_fall_back_to_unknown(self):
        for client in (
            _groq_client("{not valid json"),
            _groq_client(error=TimeoutError("simulated timeout")),
        ):
            with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
                "agents.intent_classifier.Groq", return_value=client
            ):
                result = asyncio.run(
                    self.classifier.run({"message": "unclassified message"})
                )
            self.assertEqual(result.intent, "UNKNOWN")
            self.assertEqual(result.confidence, 0.0)

    def test_llm_fallback_redacts_order_ids_and_contact_details(self):
        client = _groq_client(
            json.dumps({"intent": "ORDER.TRACK", "confidence": 0.8})
        )
        history = [
            {"role": "user", "content": "My order is 87654321, call 0901234567"},
            {"role": "assistant", "content": "Please provide the order number."},
        ]
        message = "Check order 12345678, email test@example.com or call 0912345678"
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.intent_classifier.Groq", return_value=client
        ):
            asyncio.run(
                self.classifier.run(
                    {
                        "message": message,
                        "raw_message": message,
                        "history": history,
                        "language": "en",
                    }
                )
            )

        payload = json.loads(
            client.chat.completions.create.call_args.kwargs["messages"][1]["content"]
        )
        serialized = json.dumps(payload)
        for sensitive_value in (
            "12345678",
            "87654321",
            "0901234567",
            "0912345678",
            "test@example.com",
        ):
            self.assertNotIn(sensitive_value, serialized)
        self.assertIn("[redacted]", serialized)

    def test_missing_and_invalid_intent_files_fail_safely(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            config_dir = Path(temp_dir)
            (config_dir / "vi_intents.json").write_text("{invalid", encoding="utf-8")
            classifier = IntentClassifier(config_dir=config_dir)
            with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
                result = asyncio.run(
                    classifier.run({"message": "xin chào", "language": "vi"})
                )
        self.assertEqual(result.intent, "UNKNOWN")
        self.assertEqual(result.confidence, 0.0)

    def test_orchestrator_routes_new_intents_to_explicit_actions_or_fallbacks(self):
        orchestrator = Orchestrator()
        skincare = orchestrator.orchestrate(
            {
                "intent": "SKINCARE.CONCERN",
                "confidence": 0.9,
                "entities": {"skin_concern": "mụn"},
                "secondary_intents": ["PRODUCT.SEARCH"],
            },
            "da bị mụn",
        )
        self.assertEqual(skincare["action"], "search_skincare_knowledge")
        self.assertEqual(skincare["response_mode"], "skincare_knowledge")
        self.assertEqual(skincare["secondary_intents"], ["PRODUCT.SEARCH"])

        detail = orchestrator.orchestrate(
            {"intent": "PRODUCT.DETAIL", "entities": {}},
            "Sản phẩm này có hợp da nhạy cảm không?",
        )
        self.assertTrue(detail["requires_clarification"])
        self.assertEqual(detail["response_mode"], "product_detail")

        unknown = orchestrator.orchestrate(
            {"intent": "UNKNOWN", "entities": {}},
            "không rõ",
        )
        self.assertTrue(unknown["requires_clarification"])
        self.assertIn("chưa rõ nhu cầu", unknown["clarification_message"])

        faq = orchestrator.orchestrate(
            {"intent": "FAQ.PAYMENT", "confidence": 0.9, "entities": {}},
            "Có hỗ trợ COD không?",
        )
        self.assertFalse(faq["requires_clarification"])
        self.assertEqual(faq["action"], "reply_template")
        self.assertEqual(faq["response_mode"], "faq_template")

    def test_order_authorization_behavior_is_preserved(self):
        orchestrator = Orchestrator()
        unauthenticated = orchestrator.orchestrate(
            {"intent": "ORDER.TRACK", "entities": {}},
            "tra cứu đơn hàng",
        )
        self.assertEqual(unauthenticated["action"], "require_auth")
        self.assertEqual(unauthenticated["response_mode"], "require_auth")


if __name__ == "__main__":
    unittest.main()
