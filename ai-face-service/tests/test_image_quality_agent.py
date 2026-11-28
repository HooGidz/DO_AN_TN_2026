import json
import unittest

import numpy as np

from agents.image_quality_agent import ImageQualityAgent


class StubFaceDetector:
    def __init__(self, detections):
        self.detections = detections

    def detect(self, image_bgr):
        return self.detections


class ImageQualityAgentTests(unittest.TestCase):
    def setUp(self):
        self.agent = ImageQualityAgent(face_detector=StubFaceDetector([object()]))
        rng = np.random.default_rng(42)
        self.clear_image = rng.integers(
            80,
            180,
            size=(240, 320, 3),
            dtype=np.uint8,
        )

    def test_accepts_clear_image_with_face(self):
        result = self.agent.analyze(self.clear_image)

        self.assertTrue(result["acceptable"])
        self.assertTrue(result["technical_quality_acceptable"])
        self.assertTrue(result["face_detected"])
        self.assertEqual(result["width"], 320)
        self.assertEqual(result["height"], 240)
        self.assertEqual(result["brightness"], "good")
        self.assertGreaterEqual(
            result["blur_score"],
            ImageQualityAgent.MIN_BLUR_SCORE,
        )
        self.assertEqual(result["warnings"], [])
        json.dumps(result)

    def test_rejects_empty_or_malformed_image(self):
        for image in (None, np.empty((0, 0, 3), dtype=np.uint8), np.zeros((20, 20))):
            with self.subTest(image=image):
                result = self.agent.analyze(image)
                self.assertFalse(result["acceptable"])
                self.assertTrue(result["warnings"])

    def test_rejects_image_without_face(self):
        agent = ImageQualityAgent(face_detector=StubFaceDetector([]))

        result = agent.analyze(self.clear_image)

        self.assertFalse(result["acceptable"])
        self.assertTrue(result["technical_quality_acceptable"])
        self.assertFalse(result["face_detected"])
        self.assertIn("Không tìm thấy khuôn mặt nào trong ảnh.", result["warnings"])

    def test_rejects_dark_and_overexposed_images(self):
        dark_image = np.full((240, 320, 3), 20, dtype=np.uint8)
        bright_image = np.full((240, 320, 3), 240, dtype=np.uint8)

        dark_result = self.agent.analyze(dark_image)
        bright_result = self.agent.analyze(bright_image)

        self.assertFalse(dark_result["acceptable"])
        self.assertFalse(dark_result["technical_quality_acceptable"])
        self.assertEqual(dark_result["brightness"], "dark")
        self.assertIn("Ảnh quá tối.", dark_result["warnings"])
        self.assertFalse(bright_result["acceptable"])
        self.assertFalse(bright_result["technical_quality_acceptable"])
        self.assertEqual(bright_result["brightness"], "bright")
        self.assertIn("Ảnh quá sáng.", bright_result["warnings"])

    def test_rejects_blurry_or_small_image(self):
        blurry_image = np.full((240, 320, 3), 120, dtype=np.uint8)
        small_image = np.full((64, 64, 3), 120, dtype=np.uint8)

        blurry_result = self.agent.analyze(blurry_image)
        small_result = self.agent.analyze(small_image)

        self.assertFalse(blurry_result["acceptable"])
        self.assertFalse(blurry_result["technical_quality_acceptable"])
        self.assertIn("Ảnh quá mờ.", blurry_result["warnings"])
        self.assertFalse(small_result["acceptable"])
        self.assertFalse(small_result["technical_quality_acceptable"])
        self.assertTrue(any("Kích thước ảnh quá nhỏ" in w for w in small_result["warnings"]))


if __name__ == "__main__":
    unittest.main()
