import unittest
from pathlib import Path

from agents.skin_attribute_agent import SkinAttributeAgent
from skin_analyzer import FEATURE_COLS, SkinAnalyzerService


BASE_DIR = Path(__file__).resolve().parents[1]
SAMPLE_IMAGE = BASE_DIR / "17.jpg"
MODEL_WEIGHTS = (
    BASE_DIR
    / "skin-analysis-project"
    / "models"
    / "skin_analysis_model.pth"
)


class FakeAnalyzer:
    def __init__(self, scores):
        self.scores = scores

    def predict(self, image_bytes):
        return self.scores


class SkinAttributeAgentTests(unittest.TestCase):
    def test_requires_non_empty_image_bytes(self):
        agent = SkinAttributeAgent(
            analyzer=FakeAnalyzer({name: 1.0 for name in FEATURE_COLS})
        )

        for image_bytes in (b"", None, "not bytes"):
            with self.subTest(image_bytes=image_bytes):
                with self.assertRaises(ValueError):
                    agent.analyze(image_bytes)

    def test_returns_ordered_and_clamped_attributes(self):
        scores = {name: 2.0 for name in FEATURE_COLS}
        scores[FEATURE_COLS[0]] = 8.0
        scores[FEATURE_COLS[1]] = -1.0
        agent = SkinAttributeAgent(analyzer=FakeAnalyzer(scores))

        result = agent.analyze(b"image-bytes")

        self.assertEqual(list(result["attributes"]), FEATURE_COLS)
        self.assertEqual(len(result["attributes"]), 18)
        self.assertEqual(result["attributes"][FEATURE_COLS[0]], 5.0)
        self.assertEqual(result["attributes"][FEATURE_COLS[1]], 0.0)
        self.assertTrue(
            all(0.0 <= score <= 5.0 for score in result["attributes"].values())
        )
        self.assertEqual(len(result["top_concern_attributes"]), 5)
        self.assertEqual(result["scale"], "0-5")

    def test_rejects_missing_model_attributes(self):
        agent = SkinAttributeAgent(analyzer=FakeAnalyzer({FEATURE_COLS[0]: 1.0}))

        with self.assertRaisesRegex(ValueError, "Model không trả đủ thuộc tính"):
            agent.analyze(b"image-bytes")

    def test_runs_real_model_on_sample_image_with_cpu(self):
        if not SAMPLE_IMAGE.is_file():
            self.skipTest(f"Sample image not found: {SAMPLE_IMAGE}")
        if not MODEL_WEIGHTS.is_file():
            self.skipTest(f"Model weights not found: {MODEL_WEIGHTS}")

        service = SkinAnalyzerService(weights_path=MODEL_WEIGHTS, device="cpu")
        agent = SkinAttributeAgent(analyzer=service)
        result = agent.analyze(SAMPLE_IMAGE.read_bytes())

        self.assertEqual(list(result["attributes"]), FEATURE_COLS)
        self.assertEqual(len(result["attributes"]), 18)
        self.assertTrue(
            all(0.0 <= score <= 5.0 for score in result["attributes"].values())
        )
        self.assertGreaterEqual(len(result["top_concern_attributes"]), 3)
        self.assertLessEqual(len(result["top_concern_attributes"]), 5)
        self.assertEqual(result["scale"], "0-5")
        print(
            f"CPU inference verified: {len(result['attributes'])} attributes, "
            f"top concerns={result['top_concern_attributes']}"
        )


if __name__ == "__main__":
    unittest.main()
