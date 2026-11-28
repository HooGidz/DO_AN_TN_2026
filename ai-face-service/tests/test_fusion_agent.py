import unittest

from agents.fusion_agent import FusionAgent
from skin_analyzer import FEATURE_COLS


def quality_result(acceptable=True):
    return {
        "acceptable": acceptable,
        "technical_quality_acceptable": acceptable,
        "face_detected": acceptable,
        "width": 640,
        "height": 480,
        "brightness": "good" if acceptable else "dark",
        "blur_score": 250.0,
        "warnings": [] if acceptable else ["Ảnh quá tối."],
    }


def acne_result(total, severity):
    return {
        "total": total,
        "overall_severity": severity,
        "model_confidence": 0.8,
        "regions": {},
    }


def skin_result(**overrides):
    attributes = {name: 0.5 for name in FEATURE_COLS}
    attributes.update(overrides)
    return {"attributes": attributes, "scale": "0-5"}


class FusionAgentTests(unittest.TestCase):
    def setUp(self):
        self.agent = FusionAgent()

    def test_rejects_unacceptable_image_quality(self):
        result = self.agent.fuse(
            quality_result(acceptable=False),
            {},
            {},
        )

        self.assertEqual(result["overall_severity"], "insufficient_image_quality")
        self.assertEqual(result["risk_level"], "unknown")
        self.assertEqual(result["confidence"], 0.0)
        self.assertFalse(result["requires_dermatologist"])
        self.assertEqual(result["top_findings"], [])
        self.assertIn("Ảnh quá tối.", result["warnings"])

    def test_fuses_technically_good_closeup_without_a_detected_face(self):
        quality = quality_result()
        quality["face_detected"] = False
        quality["acceptable"] = False

        result = self.agent.fuse(
            quality,
            acne_result(2, "Mild"),
            skin_result(),
        )

        self.assertEqual(result["overall_severity"], "Mild")
        self.assertTrue(result["source_summary"]["image_quality"]["technical_quality_acceptable"])
        self.assertFalse(result["source_summary"]["image_quality"]["face_detected"])
        self.assertTrue(
            any("Không phát hiện khuôn mặt" in warning for warning in result["warnings"])
        )

    def test_fuses_mild_severity(self):
        result = self.agent.fuse(
            quality_result(),
            acne_result(2, "Mild"),
            skin_result(**{"Blackheads": 2.4}),
        )

        self.assertEqual(result["overall_severity"], "Mild")
        self.assertEqual(result["risk_level"], "low")
        self.assertFalse(result["requires_dermatologist"])
        self.assertGreater(result["confidence"], 0.0)

    def test_fuses_moderate_severity(self):
        result = self.agent.fuse(
            quality_result(),
            acne_result(5, "Moderate"),
            skin_result(**{"Redness Severity": 3.2}),
        )

        self.assertEqual(result["overall_severity"], "Moderate")
        self.assertEqual(result["risk_level"], "moderate")
        self.assertFalse(result["requires_dermatologist"])

    def test_fuses_severe_severity_and_recommends_dermatologist(self):
        result = self.agent.fuse(
            quality_result(),
            acne_result(7, "Severe"),
            skin_result(
                **{
                    "Acne Severity": 4.3,
                    "Skin Irritation": 4.1,
                    "Redness Severity": 4.2,
                }
            ),
        )

        self.assertEqual(result["overall_severity"], "Severe")
        self.assertEqual(result["risk_level"], "high")
        self.assertTrue(result["requires_dermatologist"])
        self.assertTrue(
            any("bác sĩ da liễu" in warning for warning in result["warnings"])
        )

    def test_warns_and_reduces_confidence_when_sources_conflict(self):
        quality = quality_result()
        skin = skin_result(**{"Acne Severity": 4.5})
        consistent = self.agent.fuse(
            quality,
            acne_result(0, "Healthy"),
            skin_result(**{"Acne Severity": 2.5}),
        )
        conflicting = self.agent.fuse(
            quality,
            acne_result(0, "Healthy"),
            skin,
        )

        self.assertEqual(conflicting["overall_severity"], "Severe")
        self.assertLess(conflicting["confidence"], consistent["confidence"])
        self.assertTrue(
            any("khác biệt đáng kể" in warning for warning in conflicting["warnings"])
        )

    def test_rejects_incomplete_attribute_payload(self):
        with self.assertRaisesRegex(ValueError, "thiếu thuộc tính"):
            self.agent.fuse(
                quality_result(),
                acne_result(0, "Healthy"),
                {"attributes": {"Acne Severity": 1.0}},
            )


if __name__ == "__main__":
    unittest.main()
