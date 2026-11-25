import unittest

from agents.acne_agent import AcneAgent, REGION_NAMES


def make_detections(count, confidence=0.8):
    return [
        {
            "bbox": [40, 40, 50, 50],
            "confidence": confidence,
            "label": "acne",
        }
        for _ in range(count)
    ]


class AcneAgentTests(unittest.TestCase):
    def setUp(self):
        self.agent = AcneAgent()

    def test_overall_severity_thresholds(self):
        cases = (
            (0, "Healthy"),
            (2, "Mild"),
            (5, "Moderate"),
            (7, "Severe"),
        )
        for count, expected in cases:
            with self.subTest(count=count):
                result = self.agent.analyze(make_detections(count))
                self.assertEqual(result["total"], count)
                self.assertEqual(result["overall_severity"], expected)
                self.assertEqual(result["severity"], expected)

    def test_emits_stable_region_schema_and_canonical_keys(self):
        result = self.agent.analyze(
            [{"bbox": [40, 40, 50, 50], "confidence": 0.8}],
            face_regions=[{"name": "fore_head", "bbox": [0, 0, 100, 100]}],
        )

        self.assertEqual(tuple(result["regions"]), REGION_NAMES)
        self.assertEqual(result["regions"]["forehead"]["count"], 1)
        self.assertEqual(result["detections"][0]["region"], "forehead")
        self.assertEqual(result["region_acne_counts"]["forehead"], 1)
        self.assertEqual(result["model_confidence"], 0.8)

    def test_does_not_infer_region_from_step1_context_by_default(self):
        result = self.agent.analyze(
            [{"bbox": [45, 5, 55, 15], "confidence": 0.7}],
            step1_context={"bbox": [0, 0, 100, 100]},
            image_size=(100, 100),
        )

        self.assertIsNone(result["detections"][0]["region"])
        self.assertEqual(result["regions"]["forehead"]["count"], 0)

    def test_legacy_bbox_mapping_requires_explicit_opt_in(self):
        result = self.agent.analyze(
            [{"bbox": [45, 5, 55, 15], "confidence": 0.7}],
            step1_context={"bbox": [0, 0, 100, 100]},
            image_size=(100, 100),
            legacy_bbox_mapping=True,
        )

        self.assertEqual(result["detections"][0]["region"], "forehead")

    def test_model_confidence_is_clamped_to_zero_one(self):
        result = self.agent.analyze(
            [
                {"bbox": [0, 0, 2, 2], "confidence": 1.5},
                {"bbox": [2, 2, 4, 4], "confidence": -0.5},
            ]
        )

        self.assertEqual(result["model_confidence"], 0.5)
        self.assertTrue(0.0 <= result["model_confidence"] <= 1.0)


if __name__ == "__main__":
    unittest.main()
