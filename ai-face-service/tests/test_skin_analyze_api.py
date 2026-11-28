import unittest
from contextlib import ExitStack
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import cv2
import numpy as np
from fastapi.testclient import TestClient

import api_step1
from skin_analyzer import FEATURE_COLS


class SkinAnalyzeEndpointTests(unittest.TestCase):
    def setUp(self):
        self.original_state = {
            name: getattr(api_step1, name)
            for name in (
                "pipeline",
                "acne_model",
                "face_region_model",
                "sahi_detection_model",
                "image_quality_agent",
                "skin_attribute_agent",
                "groq_explanation_agent",
            )
        }
        self.original_agent_status = {
            name: dict(status) for name, status in api_step1.agent_status.items()
        }
        self.stack = ExitStack()
        self.addCleanup(self._restore_api_state)
        self.addCleanup(self.stack.close)
        self.quality_agent = SimpleNamespace(
            analyze=Mock(
                return_value={
                    "acceptable": True,
                    "technical_quality_acceptable": True,
                    "face_detected": True,
                    "width": 128,
                    "height": 128,
                    "brightness": "good",
                    "blur_score": 250.0,
                    "warnings": [],
                }
            )
        )
        self.skin_agent = SimpleNamespace(
            analyze=Mock(
                return_value={
                    "attributes": {name: 0.0 for name in FEATURE_COLS},
                    "top_concern_attributes": [],
                    "scale": "0-5",
                }
            )
        )
        self.groq_agent = SimpleNamespace(
            client=object(),
            explain=AsyncMock(
                return_value={
                    "summary": "Đánh giá hỗ trợ dựa trên các dấu hiệu trong ảnh.",
                    "recommendations": ["Theo dõi tình trạng da."],
                    "lifestyle_advice": [],
                    "follow_up_questions": ["Tình trạng xuất hiện từ khi nào?"],
                    "disclaimer": "Thông tin tham khảo.",
                    "sources": [
                        {
                            "id": "aad_acne_skin_care_2022",
                            "title": "6 skin care habits that can clear acne",
                            "url": "https://www.aad.org/public/diseases/acne/skin-care/tips",
                        }
                    ],
                }
            ),
        )

        patches = (
            patch.object(api_step1.UnifacePipeline, "get_instance", return_value=SimpleNamespace(detector=object())),
            patch.object(api_step1, "ImageQualityAgent", return_value=self.quality_agent),
            patch.object(api_step1, "SkinAttributeAgent", return_value=self.skin_agent),
            patch.object(api_step1, "GroqExplanationAgent", return_value=self.groq_agent),
            patch.object(api_step1, "get_acne_model", return_value=object()),
            patch.object(api_step1, "get_face_region_model", return_value=object()),
            patch.object(api_step1, "load_sahi_detection_model", return_value=object()),
        )
        for patcher in patches:
            self.stack.enter_context(patcher)
        self.acne_predictor = self.stack.enter_context(
            patch.object(
                api_step1,
                "detect_acne_in_api",
                return_value={
                    "total": 2,
                    "overall_severity": "Mild",
                    "regions": {"forehead": {"count": 2, "severity": "Mild"}},
                    "detections": [],
                    "model_confidence": 0.8,
                },
            ),
        )

        self.client = self.stack.enter_context(TestClient(api_step1.app))
        image = np.zeros((128, 128, 3), dtype=np.uint8)
        encoded, buffer = cv2.imencode(".jpg", image)
        self.assertTrue(encoded)
        self.image_bytes = buffer.tobytes()

    def _restore_api_state(self):
        for name, value in self.original_state.items():
            setattr(api_step1, name, value)
        api_step1.agent_status.clear()
        api_step1.agent_status.update(self.original_agent_status)

    def post_image(self, image_bytes=None, content_type="image/jpeg", data=None):
        return self.client.post(
            "/api/v1/skin/analyze",
            files={
                "file": (
                    "face.jpg",
                    self.image_bytes if image_bytes is None else image_bytes,
                    content_type,
                )
            },
            data=data or {},
        )

    def test_runs_pipeline_and_returns_documented_schema(self):
        response = self.post_image()

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(
            set(payload),
            {
                "analysis_id",
                "quality",
                "skin_attributes",
                "acne",
                "fusion",
                "summary",
                "recommendations",
                "follow_up_questions",
                "warnings",
                "requires_dermatologist",
                "confidence",
                "disclaimer",
                "sources",
            },
        )
        self.assertTrue(payload["analysis_id"])
        self.assertEqual(len(payload["skin_attributes"]["attributes"]), 18)
        self.assertEqual(payload["acne"]["total"], 2)
        self.assertEqual(payload["summary"], "Đánh giá hỗ trợ dựa trên các dấu hiệu trong ảnh.")
        self.assertEqual(payload["sources"][0]["id"], "aad_acne_skin_care_2022")

    def test_debug_option_returns_stage_status_and_duration(self):
        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        debug = response.json()["debug"]
        self.assertEqual(debug["agents"]["safety"], "completed")
        self.assertIn("processing_ms", debug)

    def test_quality_gate_skips_detection_and_attribute_models(self):
        self.quality_agent.analyze.return_value = {
            "acceptable": False,
            "technical_quality_acceptable": False,
            "face_detected": True,
            "width": 128,
            "height": 128,
            "brightness": "dark",
            "blur_score": 250.0,
            "warnings": ["Ảnh quá tối."],
        }

        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.acne_predictor.assert_not_called()
        self.skin_agent.analyze.assert_not_called()
        self.assertEqual(payload["fusion"]["overall_severity"], "insufficient_image_quality")
        self.assertEqual(payload["debug"]["agents"]["acne"], "skipped_quality_gate")

    def test_runs_skin_agents_for_technically_good_closeup_without_face(self):
        self.quality_agent.analyze.return_value = {
            "acceptable": False,
            "technical_quality_acceptable": True,
            "face_detected": False,
            "width": 320,
            "height": 240,
            "brightness": "good",
            "blur_score": 250.0,
            "warnings": ["Không tìm thấy khuôn mặt nào trong ảnh."],
        }

        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.acne_predictor.assert_called_once()
        self.skin_agent.analyze.assert_called_once()
        self.assertEqual(payload["acne"]["total"], 2)
        self.assertEqual(payload["debug"]["agents"]["acne"], "completed")
        self.assertEqual(payload["debug"]["agents"]["skin_attributes"], "completed")
        self.assertEqual(payload["fusion"]["overall_severity"], "Mild")
        self.assertIn(
            "Không tìm thấy khuôn mặt nào trong ảnh.",
            payload["warnings"],
        )

    def test_quality_agent_exception_returns_insufficient_quality_response(self):
        self.quality_agent.analyze.side_effect = RuntimeError("detector failed")

        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["debug"]["agent_errors"]["image_quality"], "RuntimeError")
        self.assertEqual(payload["fusion"]["overall_severity"], "insufficient_image_quality")
        self.acne_predictor.assert_not_called()
        self.skin_agent.analyze.assert_not_called()

    def test_skin_attribute_exception_returns_partial_response(self):
        self.skin_agent.analyze.side_effect = RuntimeError("resnet failed")

        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["debug"]["agent_errors"]["skin_attributes"], "RuntimeError")
        self.assertEqual(payload["fusion"]["overall_severity"], "insufficient_image_quality")

    def test_rejects_non_image_content_type(self):
        response = self.post_image(content_type="text/plain")

        self.assertEqual(response.status_code, 400)

    def test_rejects_undecodable_image(self):
        response = self.post_image(image_bytes=b"not an image")

        self.assertEqual(response.status_code, 400)

    def test_rejects_upload_larger_than_five_megabytes(self):
        response = self.post_image(image_bytes=b"x" * (5 * 1024 * 1024 + 1))

        self.assertEqual(response.status_code, 413)

    def test_invalid_include_debug_value_returns_validation_error(self):
        response = self.post_image(data={"include_debug": "not-a-boolean"})

        self.assertEqual(response.status_code, 422)

    def test_reports_unavailable_models_with_service_unavailable(self):
        original = api_step1.agent_status["skin_attributes"]
        api_step1.agent_status["skin_attributes"] = {"ready": False}
        try:
            response = self.post_image()
        finally:
            api_step1.agent_status["skin_attributes"] = original

        self.assertEqual(response.status_code, 503)
        self.assertIn("skin_attributes", response.json()["detail"]["agents"])

    def test_agent_failure_returns_partial_safe_response_not_server_error(self):
        with patch.object(
            api_step1,
            "detect_acne_in_api",
            side_effect=RuntimeError("model inference failed"),
        ):
            response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("Không thể hoàn tất bước phát hiện mụn.", payload["warnings"])
        self.assertEqual(payload["debug"]["agent_errors"]["acne"], "RuntimeError")
        self.assertEqual(payload["fusion"]["overall_severity"], "insufficient_image_quality")

    def test_groq_timeout_does_not_fail_the_endpoint(self):
        self.groq_agent.explain.side_effect = TimeoutError("timed out")

        response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        self.assertIn("groq", response.json()["debug"]["agent_errors"])
        self.assertTrue(response.json()["disclaimer"])

    def test_safety_agent_exception_uses_fail_closed_response(self):
        with patch.object(
            api_step1.safety_agent,
            "check",
            side_effect=RuntimeError("safety check failed"),
        ):
            response = self.post_image(data={"include_debug": "true"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("safety", payload["debug"]["agent_errors"])
        self.assertIn("đã dùng thông báo dự phòng", " ".join(payload["warnings"]))
        self.assertEqual(payload["recommendations"], [])

    def test_health_reports_readiness_for_each_agent(self):
        response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.json()["agents"]),
            {
                "image_quality",
                "acne",
                "skin_attributes",
                "fusion",
                "groq",
                "safety",
            },
        )


if __name__ == "__main__":
    unittest.main()
