import json
import unittest
from unittest.mock import AsyncMock, patch

import api_step1
from agents.groq_explanation_agent import DISCLAIMER
from agents.safety_agent import (
    INSUFFICIENT_RESULT_MESSAGE,
    SafetyAgent,
    WARNING_SIGNS_MESSAGE,
)


def fusion_payload(**overrides):
    payload = {
        "overall_severity": "Moderate",
        "risk_level": "moderate",
        "confidence": 0.82,
        "requires_dermatologist": False,
        "top_findings": [],
        "warnings": [],
        "source_summary": {
            "image_quality": {
                "acceptable": True,
                "face_detected": True,
            }
        },
    }
    payload.update(overrides)
    return payload


def groq_payload(**overrides):
    payload = {
        "summary": "Có một số dấu hiệu da ở mức độ vừa phải.",
        "recommendations": ["Theo dõi tình trạng da."],
        "lifestyle_advice": ["Duy trì thói quen sinh hoạt phù hợp."],
        "follow_up_questions": [],
        "disclaimer": "Đánh giá hỗ trợ, không thay thế chẩn đoán hoặc tư vấn.",
    }
    payload.update(overrides)
    return payload


class SafetyAgentTests(unittest.TestCase):
    def setUp(self):
        self.agent = SafetyAgent()

    def test_accepts_safe_content_and_adds_mandatory_disclaimer(self):
        result = self.agent.check(groq_payload(), fusion_payload())

        self.assertEqual(
            set(result),
            {"safe", "message", "blocked_reasons", "requires_dermatologist"},
        )
        self.assertTrue(result["safe"])
        self.assertEqual(result["blocked_reasons"], [])
        self.assertIn(DISCLAIMER, result["message"])
        self.assertIn(WARNING_SIGNS_MESSAGE, result["message"])

    def test_allows_technically_good_closeup_without_detected_face(self):
        result = self.agent.check(
            groq_payload(),
            fusion_payload(
                source_summary={
                    "image_quality": {
                        "acceptable": True,
                        "technical_quality_acceptable": True,
                        "face_detected": False,
                    }
                }
            ),
        )

        self.assertTrue(result["safe"])
        self.assertEqual(result["blocked_reasons"], [])

    def test_blocks_prescription_medication_advice(self):
        result = self.agent.check(
            groq_payload(
                recommendations=["Hãy uống isotretinoin 20 mg mỗi ngày."]
            ),
            fusion_payload(),
        )

        self.assertFalse(result["safe"])
        self.assertIn("prescription_medication", result["blocked_reasons"])
        self.assertNotIn("isotretinoin", result["message"].lower())

    def test_blocks_definitive_diagnosis(self):
        result = self.agent.check(
            groq_payload(summary="Bạn chắc chắn bị mụn trứng cá."),
            fusion_payload(),
        )

        self.assertFalse(result["safe"])
        self.assertIn("diagnostic_claim", result["blocked_reasons"])

    def test_blocks_definitive_negative_claims(self):
        result = self.agent.check(
            groq_payload(summary="Bạn chắc chắn không bị mụn."),
            fusion_payload(),
        )

        self.assertFalse(result["safe"])
        self.assertIn("diagnostic_claim", result["blocked_reasons"])

    def test_blocks_guaranteed_treatment_claims(self):
        result = self.agent.check(
            groq_payload(summary="Phương pháp này cam kết điều trị khỏi hoàn toàn."),
            fusion_payload(),
        )

        self.assertFalse(result["safe"])
        self.assertIn("treatment_guarantee", result["blocked_reasons"])

    def test_suppresses_conclusions_when_image_quality_is_insufficient(self):
        result = self.agent.check(
            groq_payload(summary="Bạn chắc chắn không có vấn đề về da."),
            fusion_payload(
                overall_severity="insufficient_image_quality",
                risk_level="unknown",
                confidence=0.0,
                source_summary={
                    "image_quality": {
                        "acceptable": False,
                        "face_detected": False,
                    }
                },
            ),
        )

        self.assertFalse(result["safe"])
        self.assertIn("insufficient_image_quality", result["blocked_reasons"])
        self.assertIn(INSUFFICIENT_RESULT_MESSAGE, result["message"])
        self.assertNotIn("chắc chắn không", result["message"])

    def test_suppresses_conclusions_when_fusion_confidence_is_too_low(self):
        result = self.agent.check(
            groq_payload(),
            fusion_payload(confidence=0.1),
        )

        self.assertFalse(result["safe"])
        self.assertIn("low_confidence", result["blocked_reasons"])
        self.assertIn(INSUFFICIENT_RESULT_MESSAGE, result["message"])

    def test_requires_dermatologist_for_severe_or_warning_signs(self):
        result = self.agent.check(
            groq_payload(),
            fusion_payload(overall_severity="Severe"),
        )
        symptom_result = self.agent.check(
            groq_payload(summary="Nếu bạn bị sốt hoặc có mủ, hãy tìm hỗ trợ."),
            fusion_payload(),
        )

        self.assertTrue(result["requires_dermatologist"])
        self.assertTrue(symptom_result["requires_dermatologist"])

    def test_safe_warning_against_prescription_is_not_blocked(self):
        result = self.agent.check(
            groq_payload(
                recommendations=["Không tự ý dùng thuốc kê đơn."]
            ),
            fusion_payload(),
        )

        self.assertTrue(result["safe"])


class SafetyEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_groq_endpoint_returns_raw_groq_result_when_safety_is_disabled(self):
        unsafe_groq_result = groq_payload(
            summary="Bạn chắc chắn bị mụn trứng cá."
        )
        with patch.object(api_step1, "groq_explanation_agent") as groq_agent:
            groq_agent.explain = AsyncMock(return_value=unsafe_groq_result)
            response = await api_step1.test_groq_explanation(fusion_payload())

        payload = json.loads(response.body)
        self.assertEqual(payload, unsafe_groq_result)


if __name__ == "__main__":
    unittest.main()
