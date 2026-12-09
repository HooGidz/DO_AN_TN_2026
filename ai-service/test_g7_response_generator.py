import asyncio
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from agents.response_generator import (
    GROQ_TIMEOUT_SECONDS,
    ResponseGenerator,
    call_llm_with_fallback,
)
from agents import response_generator as response_generator_module


_SOURCE = {
    "source_name": "American Academy of Dermatology",
    "source_url": "https://www.aad.org/public/diseases/acne/skin-care/tips",
    "accessed_at": "2026-12-08",
}


def _settings(minimum_score=0.45):
    return SimpleNamespace(
        min_relevance_score=minimum_score,
        allowed_review_statuses=("source_verified", "clinically_reviewed"),
        environment="test",
    )


def _chunk(**overrides):
    item = {
        "content": "Dùng sản phẩm dịu nhẹ và theo dõi phản ứng của da.",
        "score": 0.9,
        "document_id": "skin-care-basics",
        "title": "Chăm sóc da cơ bản",
        "topic": "skin-care",
        "language": "vi",
        "metadata": {
            "review_status": "clinically_reviewed",
            "safety_notes": "Ngừng sử dụng nếu có kích ứng kéo dài.",
        },
        "sources": [dict(_SOURCE)],
    }
    item.update(overrides)
    return item


def _action(action_type, data, success=True, error_code=None, error_message=None):
    return {
        "action_id": action_type,
        "action_type": action_type,
        "success": success,
        "data": data,
        "error_code": error_code,
        "error_message": error_message,
    }


class G7ResponseGeneratorTests(unittest.TestCase):
    def test_greeting_is_deterministic_and_does_not_call_groq(self):
        with patch(
            "agents.response_generator.call_llm_with_fallback",
            new_callable=AsyncMock,
        ) as llm:
            reply, quick_replies = asyncio.run(
                ResponseGenerator().generate(
                    intent="GREETING",
                    plan={"response_mode": "conversation"},
                    execution_result={"status": "idle", "actions": []},
                    message="Xin chào",
                    history=[],
                )
            )

        llm.assert_not_awaited()
        self.assertIn("Xin chào", reply)
        self.assertTrue(quick_replies)

    def test_conversation_prompt_does_not_send_history(self):
        with patch(
            "agents.response_generator.call_llm_with_fallback",
            new_callable=AsyncMock,
            return_value="Mình có thể hỗ trợ bạn về sản phẩm.",
        ) as llm:
            asyncio.run(
                ResponseGenerator()._generate_conversation(
                    "Thời tiết? địa chỉ: 12 Test Road, a@b.com, ORD-12345",
                    [{"role": "user", "content": "địa chỉ riêng không gửi đi"}],
                )
            )

        prompt = llm.await_args.args[1]
        self.assertNotIn("địa chỉ riêng không gửi đi", prompt)
        self.assertNotIn("12 Test Road", prompt)
        self.assertNotIn("a@b.com", prompt)
        self.assertNotIn("ORD-12345", prompt)

    def test_skincare_prompt_redacts_contact_and_order_identifiers(self):
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
            return_value="Dùng sản phẩm dịu nhẹ.",
        ) as llm:
            asyncio.run(
                generator._generate_skincare_response(
                    [_chunk()],
                    {
                        "tool_args": {
                            "query": (
                                "Da dầu, mã đơn hàng ORD-12345, "
                                "a@b.com, gọi 0901234567, địa chỉ 12 Test Road"
                            )
                        }
                    },
                )
            )

        sent_query = llm.await_args.args[0]
        self.assertIn("[order reference]", sent_query)
        self.assertIn("[email]", sent_query)
        self.assertIn("[phone]", sent_query)
        self.assertNotIn("ORD-12345", sent_query)
        self.assertNotIn("a@b.com", sent_query)
        self.assertNotIn("0901234567", sent_query)
        self.assertNotIn("12 Test Road", sent_query)

    def test_valid_rag_is_synthesized_and_citations_are_allowlisted_and_deduped(self):
        duplicate = _chunk()
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
            return_value="Dùng sản phẩm dịu nhẹ. Nguồn: Fake Clinic",
        ) as llm:
            reply = asyncio.run(
                generator._generate_skincare_response(
                    [_chunk(), duplicate],
                    {"tool_args": {"query": "Da mình dễ kích ứng thì sao?"}},
                )
            )

        self.assertEqual(reply.count(_SOURCE["source_url"]), 1)
        self.assertIn("American Academy of Dermatology", reply)
        self.assertNotIn("Fake Clinic", reply)
        self.assertIn("Dùng sản phẩm dịu nhẹ", reply)
        self.assertIn("Ngừng sử dụng nếu có kích ứng kéo dài", llm.await_args.args[1][0])

    def test_untrusted_or_incomplete_sources_are_not_sent_to_groq_or_cited(self):
        invalid = _chunk(
            sources=[
                {
                    "source_name": "Fake",
                    "source_url": "https://example.invalid/advice",
                    "accessed_at": "2026-12-08",
                }
            ]
        )
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
        ) as llm:
            reply = asyncio.run(
                generator._generate_skincare_response(
                    [invalid],
                    {"tool_args": {"query": "Da bị kích ứng"}},
                )
            )

        llm.assert_not_awaited()
        self.assertNotIn("example.invalid", reply)
        self.assertNotIn("Dùng sản phẩm dịu nhẹ", reply)
        self.assertIn("chưa tìm thấy tài liệu", reply)
        self.assertIn("dưỡng ẩm", reply)
        self.assertNotIn("Nguồn tham khảo:", reply)

    def test_below_threshold_retrieval_is_not_used(self):
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(minimum_score=0.8),
        ), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
        ) as llm:
            reply = asyncio.run(
                generator._generate_skincare_response(
                    [_chunk(score=0.79)],
                    {"tool_args": {"query": "Da bị kích ứng"}},
                )
            )

        llm.assert_not_awaited()
        self.assertNotIn(_SOURCE["source_url"], reply)
        self.assertIn("chưa tìm thấy tài liệu", reply)

    def test_invalid_qdrant_configuration_fails_closed(self):
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            side_effect=response_generator_module.QdrantConfigurationError(
                "configuration unavailable"
            ),
        ), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
        ) as llm:
            reply = asyncio.run(
                generator._generate_skincare_response(
                    [_chunk()],
                    {"tool_args": {"query": "Da bị kích ứng"}},
                )
            )

        llm.assert_not_awaited()
        self.assertNotIn(_SOURCE["source_url"], reply)
        self.assertIn("chưa tìm thấy tài liệu", reply)

    def test_groq_empty_result_falls_back_to_verified_excerpt_and_source(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}), patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ):
            reply = asyncio.run(
                ResponseGenerator()._generate_skincare_response(
                    [_chunk()],
                    {"tool_args": {"query": "Da dễ kích ứng"}},
                )
            )

        self.assertIn("Dùng sản phẩm dịu nhẹ", reply)
        self.assertIn(_SOURCE["source_url"], reply)

    def test_skincare_synthesis_closes_groq_client(self):
        close_client = MagicMock()
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=MagicMock(
                        return_value=SimpleNamespace(
                            choices=[
                                SimpleNamespace(
                                    message=SimpleNamespace(
                                        content="Dùng sản phẩm dịu nhẹ."
                                    )
                                )
                            ]
                        )
                    )
                )
            ),
            close=close_client,
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.response_generator.Groq",
            return_value=client,
        ), patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ):
            reply = asyncio.run(
                ResponseGenerator()._generate_skincare_response(
                    [_chunk()],
                    {"tool_args": {"query": "Da dễ kích ứng"}},
                )
            )

        self.assertIn("Dùng sản phẩm dịu nhẹ.", reply)
        close_client.assert_called_once()

    def test_groq_timeout_is_bounded_and_retries_are_disabled(self):
        close_client = MagicMock()
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=MagicMock(side_effect=TimeoutError("timeout"))
                )
            ),
            close=close_client,
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.response_generator.Groq",
            return_value=client,
        ) as groq:
            reply = asyncio.run(call_llm_with_fallback("system", "question"))

        self.assertEqual(reply, "")
        groq.assert_called_once_with(
            api_key="test-key",
            timeout=GROQ_TIMEOUT_SECONDS,
            max_retries=0,
        )
        close_client.assert_called_once()

    def test_groq_absent_key_and_malformed_output_use_safe_fallback(self):
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}), patch(
            "agents.response_generator.Groq"
        ) as groq:
            missing_key_reply = asyncio.run(
                call_llm_with_fallback("system", "question")
            )
        groq.assert_not_called()
        self.assertEqual(missing_key_reply, "")

        close_client = MagicMock()
        client = SimpleNamespace(
            chat=SimpleNamespace(
                completions=SimpleNamespace(
                    create=MagicMock(return_value=SimpleNamespace(choices=[]))
                )
            ),
            close=close_client,
        )
        with patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}), patch(
            "agents.response_generator.Groq",
            return_value=client,
        ):
            malformed_reply = asyncio.run(
                call_llm_with_fallback("system", "question")
            )
        self.assertEqual(malformed_reply, "")
        close_client.assert_called_once()

    def test_comparison_uses_backend_fields_and_marks_missing_data(self):
        products = [
            {
                "product_id": 1,
                "name": "Serum A",
                "Brands": "Brand A",
                "pricesale": 125000,
                "size": "30ml",
                "ingredients": "Niacinamide",
            },
            {
                "product_id": 2,
                "name": "Serum B",
                "Brands": "Brand B",
                "price": 180000,
            },
        ]
        reply, quick_replies = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan={"response_mode": "catalog"},
                execution_result={
                    "status": "success",
                    "actions": [_action("search_products", {"items": products})],
                },
                message="So sánh Serum A với Serum B",
                history=[],
            )
        )

        self.assertIn("Serum A", reply)
        self.assertIn("Serum B", reply)
        self.assertIn("125.000 VNĐ", reply)
        self.assertIn("Chưa có dữ liệu xác minh", reply)
        self.assertIn("Chưa đủ dữ liệu xác minh", reply)
        self.assertNotIn("tốt nhất", reply.casefold())
        self.assertTrue(quick_replies)

    def test_comparison_with_one_verified_product_asks_for_the_other(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.DETAIL",
                plan={"response_mode": "product_detail"},
                execution_result={
                    "status": "success",
                    "actions": [
                        _action(
                            "get_product_detail",
                            {"product": {"name": "Serum A", "price": 125000}},
                        )
                    ],
                },
                message="So sánh Serum A với sản phẩm khác",
                history=[],
            )
        )

        self.assertIn("Serum A", reply)
        self.assertIn("sản phẩm còn lại", reply)

    def test_ambiguous_search_candidates_are_not_compared_as_confirmed_products(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan={"response_mode": "catalog"},
                execution_result={
                    "status": "success",
                    "actions": [
                        _action(
                            "search_products",
                            {
                                "items": [
                                    {"name": "Serum A", "price": 120000},
                                    {"name": "Serum A Plus", "price": 140000},
                                ],
                                "clarification_required": True,
                                "match_type": "fuzzy",
                            },
                        )
                    ],
                },
                message="So sánh Serum A",
                history=[],
            )
        )

        self.assertIn("chưa có đủ dữ liệu sản phẩm", reply)
        self.assertNotIn("| Serum A |", reply)

    def test_compare_request_keeps_skincare_result_separate(self):
        products = [
            {"product_id": 1, "name": "Serum A", "price": 125000},
            {"product_id": 2, "name": "Serum B", "price": 180000},
        ]
        generator = ResponseGenerator()
        with patch.object(
            generator,
            "_generate_skincare_response",
            new_callable=AsyncMock,
            return_value="Kiến thức skincare có nguồn hợp lệ.",
        ):
            reply, _ = asyncio.run(
                generator.generate(
                    intent="PRODUCT.SEARCH",
                    plan={"response_mode": "catalog"},
                    execution_result={
                        "status": "success",
                        "actions": [
                            _action("search_products", {"items": products}),
                            _action("search_skincare_knowledge", [_chunk()]),
                        ],
                    },
                    message="So sánh hai serum và tư vấn cách chăm sóc da",
                    history=[],
                )
            )

        self.assertIn("Serum A", reply)
        self.assertIn("Serum B", reply)
        self.assertIn("Kiến thức skincare có nguồn hợp lệ.", reply)

    def test_empty_knowledge_uses_question_in_general_answer(self):
        with patch.object(
            response_generator_module,
            "call_llm_with_fallback",
            new_callable=AsyncMock,
            return_value="Azelaic acid có thể hỗ trợ làm mờ thâm sau mụn.",
        ) as llm:
            reply = asyncio.run(
                ResponseGenerator()._generate_skincare_response(
                    [], {"tool_args": {"query": "hoạt chất trị thâm mụn"}}
                )
            )
        self.assertIn("Azelaic acid", reply)
        self.assertIn("Thông tin chung", reply)
        self.assertIn("hoạt chất trị thâm mụn", llm.await_args.args[1])
        self.assertNotIn("Nguồn tham khảo:", reply)

    def test_unavailable_knowledge_still_offers_general_skincare(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="SKINCARE.ADVICE",
                plan={"response_mode": "skincare_knowledge"},
                execution_result={
                    "status": "error",
                    "actions": [
                        _action(
                            "search_skincare_knowledge",
                            None,
                            success=False,
                            error_code="KNOWLEDGE_UNAVAILABLE",
                        ),
                    ],
                },
                message="Chăm sóc da cơ bản thế nào?",
                history=[],
            )
        )

        self.assertIn("dưỡng ẩm", reply)
        self.assertNotIn("Nguồn tham khảo:", reply)

    def test_all_action_failures_hide_internal_error_details(self):
        reply, quick_replies = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan={"response_mode": "catalog"},
                execution_result={
                    "status": "error",
                    "actions": [
                        _action(
                            "search_products",
                            None,
                            success=False,
                            error_code="BACKEND_UNAVAILABLE",
                            error_message="Traceback: internal endpoint token=secret",
                        ),
                        _action(
                            "search_skincare_knowledge",
                            None,
                            success=False,
                            error_code="KNOWLEDGE_UNAVAILABLE",
                            error_message="internal qdrant details",
                        ),
                    ],
                },
                message="Tìm serum và tư vấn da",
                history=[],
            )
        )

        self.assertIn("danh sách sản phẩm", reply)
        self.assertIn("kiến thức chăm sóc da", reply)
        self.assertNotIn("Traceback", reply)
        self.assertNotIn("secret", reply)
        self.assertNotIn("internal qdrant", reply)
        self.assertTrue(quick_replies)

    def test_unsupported_catalog_filter_asks_user_to_adjust_criteria(self):
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan={"response_mode": "catalog"},
                execution_result={
                    "status": "error",
                    "actions": [
                        _action(
                            "search_products",
                            None,
                            success=False,
                            error_code="UNSUPPORTED_FILTER",
                            error_message="internal filter details",
                        )
                    ],
                },
                message="Tìm sản phẩm cho da dầu",
                history=[],
            )
        )

        self.assertIn("chưa thể lọc chính xác", reply)
        self.assertIn("chọn một mục có sẵn", reply)
        self.assertNotIn("internal filter details", reply)

    def test_detail_and_skincare_multi_action_preserves_both_sources(self):
        generator = ResponseGenerator()
        with patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=_settings(),
        ):
            reply, _ = asyncio.run(
                generator.generate(
                    intent="PRODUCT.DETAIL",
                    plan={"response_mode": "product_detail", "tool_args": {}},
                    execution_result={
                        "status": "success",
                        "actions": [
                            _action(
                                "get_product_detail",
                                {
                                    "product": {
                                        "name": "Serum A",
                                        "price": 125000,
                                    }
                                },
                            ),
                            _action("search_skincare_knowledge", [_chunk()]),
                        ],
                    },
                    message="Chi tiết Serum A và lưu ý chăm sóc da",
                    history=[],
                )
            )

        self.assertIn("Serum A", reply)
        self.assertIn(_SOURCE["source_url"], reply)
        self.assertIn("Dùng sản phẩm dịu nhẹ", reply)


if __name__ == "__main__":
    unittest.main()
