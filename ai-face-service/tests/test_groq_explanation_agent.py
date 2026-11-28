import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from agents.groq_explanation_agent import (
    DISCLAIMER,
    GroqExplanationAgent,
    RESPONSE_FIELDS,
    SYSTEM_PROMPT,
)
from agents.skin_care_knowledge_base import SkinCareKnowledgeBase


def fusion_payload(requires_dermatologist=False):
    return {
        "overall_severity": "Moderate",
        "risk_level": "moderate",
        "confidence": 0.82,
        "top_findings": [
            {
                "source": "acne_agent",
                "name": "Mụn được phát hiện",
                "severity": "Moderate",
                "count": 5,
                "regions": ["forehead"],
            }
        ],
        "requires_dermatologist": requires_dermatologist,
        "warnings": ["Đây là kết quả hỗ trợ."],
        "source_summary": {
            "image_quality": {
                "acceptable": True,
                "technical_quality_acceptable": True,
                "face_detected": True,
                "brightness": "good",
                "blur_score": 250.0,
            },
            "acne": {
                "total": 5,
                "overall_severity": "Moderate",
                "model_confidence": 0.8,
            },
            "skin_attributes": {
                "attribute_count": 18,
                "top_attributes": [{"name": "Blackheads", "score": 3.2}],
            },
        },
    }


def groq_completion(content):
    message = SimpleNamespace(content=content)
    choice = SimpleNamespace(message=message)
    return SimpleNamespace(choices=[choice])


def valid_model_json(sources=None):
    return json.dumps(
        {
            "summary": "Kết quả cho thấy một số dấu hiệu ở mức trung bình.",
            "recommendations": ["Theo dõi tình trạng da và chăm sóc dịu nhẹ."],
            "lifestyle_advice": ["Duy trì thói quen sinh hoạt phù hợp."],
            "follow_up_questions": ["Tình trạng này xuất hiện từ khi nào?"],
            "disclaimer": "Đánh giá hỗ trợ.",
            "sources": sources or ["aad_acne_skin_care_2022"],
        },
        ensure_ascii=False,
    )


class GroqExplanationAgentTests(unittest.IsolatedAsyncioTestCase):
    def make_client(self, content):
        client = Mock()
        client.chat.completions.create.return_value = groq_completion(content)
        return client

    async def test_returns_validated_json_from_groq(self):
        client = self.make_client(valid_model_json())
        agent = GroqExplanationAgent(client=client, model="test-model", timeout=3)

        result = await agent.explain(fusion_payload())

        self.assertEqual(set(result), RESPONSE_FIELDS)
        self.assertEqual(result["summary"], "Kết quả cho thấy một số dấu hiệu ở mức trung bình.")
        self.assertEqual(result["disclaimer"], DISCLAIMER)
        client.chat.completions.create.assert_called_once()
        request = client.chat.completions.create.call_args.kwargs
        self.assertEqual(request["model"], "test-model")
        self.assertEqual(request["timeout"], 3)
        self.assertEqual(request["max_completion_tokens"], 2048)
        self.assertEqual(request["reasoning_effort"], "low")
        self.assertIn("150–250 từ tiếng Việt", SYSTEM_PROMPT)
        self.assertIn("không giả làm bác sĩ", SYSTEM_PROMPT)
        self.assertIn("không phải xác suất mắc bệnh", SYSTEM_PROMPT)
        request_payload = json.loads(request["messages"][1]["content"])
        self.assertTrue(
            request_payload["fusion_result"]["source_summary"]["image_quality"][
                "technical_quality_acceptable"
            ]
        )
        self.assertIn("knowledge_evidence", SYSTEM_PROMPT)
        user_payload = json.loads(request["messages"][1]["content"])
        self.assertIn("fusion_result", user_payload)
        self.assertTrue(user_payload["knowledge_evidence"])
        self.assertNotIn("image_bytes", json.dumps(user_payload))
        self.assertNotIn('"image":', json.dumps(user_payload))
        self.assertEqual(
            result["sources"][0]["id"],
            "aad_acne_skin_care_2022",
        )
        self.assertTrue(result["sources"][0]["url"].startswith("https://"))

    async def test_falls_back_when_groq_output_is_empty(self):
        client = self.make_client("")
        agent = GroqExplanationAgent(client=client)

        result = await agent.explain(fusion_payload())

        self.assertEqual(set(result), RESPONSE_FIELDS)
        self.assertIn("chưa thể tạo", result["summary"])
        self.assertEqual(result["recommendations"], [])

    async def test_falls_back_when_groq_json_is_invalid(self):
        client = self.make_client("```json\n{invalid}\n```")
        agent = GroqExplanationAgent(client=client)

        result = await agent.explain(fusion_payload())

        self.assertEqual(set(result), RESPONSE_FIELDS)
        self.assertIn("chưa thể tạo", result["summary"])

    async def test_falls_back_when_api_key_is_missing(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            agent = GroqExplanationAgent()

        self.assertIsNone(agent.client)
        result = await agent.explain(fusion_payload())

        self.assertEqual(set(result), RESPONSE_FIELDS)
        self.assertIn("chưa thể tạo", result["summary"])

    async def test_falls_back_on_timeout_or_sdk_exception(self):
        client = Mock()
        client.chat.completions.create.side_effect = TimeoutError("timed out")
        agent = GroqExplanationAgent(client=client, timeout=1)

        result = await agent.explain(fusion_payload())

        self.assertEqual(set(result), RESPONSE_FIELDS)
        self.assertIn("chưa thể tạo", result["summary"])

    async def test_requires_dermatologist_recommendation_is_enforced(self):
        client = self.make_client(valid_model_json())
        agent = GroqExplanationAgent(client=client)

        result = await agent.explain(fusion_payload(requires_dermatologist=True))

        self.assertTrue(
            any("bác sĩ da liễu" in item.lower() for item in result["recommendations"])
        )

    async def test_does_not_call_groq_for_insufficient_image_quality(self):
        client = self.make_client(valid_model_json())
        agent = GroqExplanationAgent(client=client)
        payload = fusion_payload()
        payload["overall_severity"] = "insufficient_image_quality"

        result = await agent.explain(payload)

        client.chat.completions.create.assert_not_called()
        self.assertIn("Ảnh chưa đạt", result["summary"])
        self.assertEqual(result["sources"], [])

    async def test_does_not_make_conclusions_without_matching_evidence(self):
        client = self.make_client(valid_model_json())
        agent = GroqExplanationAgent(client=client)
        payload = fusion_payload()
        payload["top_findings"] = [
            {"source": "skin_attribute_agent", "name": "Dark Circles Around Eyes"}
        ]
        payload["source_summary"]["acne"] = {"total": 0}
        payload["source_summary"]["skin_attributes"]["top_attributes"] = [
            {"name": "Dark Circles Around Eyes", "score": 3.7}
        ]

        result = await agent.explain(payload)

        client.chat.completions.create.assert_not_called()
        self.assertIn("chưa có bằng chứng phù hợp", result["summary"])
        self.assertEqual(result["recommendations"], [])
        self.assertEqual(result["lifestyle_advice"], [])
        self.assertEqual(result["sources"], [])

    async def test_rejects_sources_not_retrieved_from_knowledge_base(self):
        client = self.make_client(
            valid_model_json(sources=["unverified-medical-source"])
        )
        agent = GroqExplanationAgent(client=client)

        result = await agent.explain(fusion_payload())

        self.assertIn("chưa thể tạo", result["summary"])
        self.assertEqual(result["sources"], [])

    def test_curated_knowledge_base_has_provenance_and_retrieves_acne_care(self):
        knowledge_base = SkinCareKnowledgeBase()

        evidence = knowledge_base.retrieve(fusion_payload())

        self.assertTrue(evidence)
        self.assertTrue(
            all(
                item["source"]["publication_date"]
                and item["source"]["last_updated"]
                and item["source"]["origin"]
                and item["source"]["url"]
                for item in evidence
            )
        )
        self.assertTrue(any("rửa mặt" in item["content"] for item in evidence))
        self.assertTrue(
            any(item["chunk_id"] == "niams_blackheads" for item in evidence)
        )


if __name__ == "__main__":
    unittest.main()
