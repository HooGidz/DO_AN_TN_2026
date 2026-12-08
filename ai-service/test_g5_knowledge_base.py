import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from agents import executor as executor_module
from agents import response_generator as response_generator_module
from agents.action_plan import ACTION_TYPES
from agents.executor import Executor
from agents.orchestrator import Orchestrator
from agents.response_generator import ResponseGenerator
from tools import knowledge_ingestion, qdrant_search
from tools.knowledge_ingestion import (
    KnowledgeDocumentError,
    KnowledgeIngestionError,
    chunk_document,
    content_hash,
    ingest_documents,
    load_raw_documents,
    prepare_chunks,
    stable_point_id,
    validate_documents,
)
from tools.qdrant_config import (
    DEFAULT_EMBEDDING_MODEL,
    QdrantConfigurationError,
    QdrantSettings,
    load_qdrant_settings,
)
from tools.qdrant_search import (
    QdrantCollectionError,
    QdrantCollectionNotFoundError,
    QdrantEmbeddingError,
    QdrantUnavailableError,
    search_skincare,
    validate_collection,
)


_SOURCE = {
    "source_name": "American Academy of Dermatology",
    "source_url": "https://www.aad.org/public/diseases/acne/skin-care/tips",
    "accessed_at": "2026-12-08",
}


def _document(content="Da dầu cần làm sạch dịu nhẹ.", **overrides):
    document = {
        "document_id": "test-skin-care",
        "title": "Chăm sóc da cơ bản",
        "content": content,
        "category": "chăm sóc da",
        "topic": "routine",
        "language": "vi",
        "review_status": "source_verified",
        "reviewed_at": "2026-12-08",
        "evidence_level": "Thông tin chăm sóc da phổ thông.",
        "safety_notes": "Không tự chẩn đoán.",
        "version": "1.0",
        "sources": [_SOURCE],
    }
    document.update(overrides)
    return document


def _settings(environment="local", url="http://127.0.0.1:6333"):
    return QdrantSettings(
        url=url,
        collection="hoogi_skincare_vi",
        api_key=None,
        embedding_model="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        timeout_seconds=5,
        min_relevance_score=0.45,
        environment=environment,
    )


def _retrieval_item(
    content="Da dầu vẫn có thể cần dưỡng ẩm.",
    score=0.8,
    source_url=_SOURCE["source_url"],
    **payload_overrides,
):
    payload = {
        "content": content,
        "document_id": "skin-types-observation",
        "title": "Quan sát loại da",
        "topic": "skin-types",
        "language": "vi",
        "review_status": "source_verified",
        "active": True,
        "sources": [
            {
                "source_name": "AAD",
                "source_url": source_url,
                "accessed_at": "2026-12-08",
            },
        ],
        "safety_notes": "Không chẩn đoán.",
    }
    payload.update(payload_overrides)
    return SimpleNamespace(payload=payload, score=score)


class FakeEmbedder:
    def __init__(self, vector=None, fail=False):
        self.vector = vector or [0.1, 0.2, 0.3]
        self.fail = fail
        self.document_calls = []
        self.query_calls = []

    def embed(self, documents):
        self.document_calls.append(documents)
        if self.fail:
            raise RuntimeError("model failure")
        return [self.vector for _ in documents]

    def query_embed(self, query):
        self.query_calls.append(query)
        if self.fail:
            raise RuntimeError("model failure")
        return iter([self.vector])


class FakeQdrant:
    def __init__(self, points=None, fail_upsert=False, query_error=None):
        self.points = points or []
        self.fail_upsert = fail_upsert
        self.query_error = query_error
        self.upsert_calls = []
        self.payload_updates = []
        self.query_calls = []
        self.collection_info = SimpleNamespace(
            config=SimpleNamespace(
                params=SimpleNamespace(
                    vectors=SimpleNamespace(size=3, distance="Cosine")
                )
            )
        )

    def get_collection(self, collection_name):
        return self.collection_info

    def upsert(self, **kwargs):
        if self.fail_upsert:
            raise RuntimeError("write failure")
        self.upsert_calls.append(kwargs)

    def scroll(self, **kwargs):
        return self.points, None

    def set_payload(self, **kwargs):
        self.payload_updates.append(kwargs)

    def query_points(self, **kwargs):
        self.query_calls.append(kwargs)
        if self.query_error:
            raise self.query_error
        return SimpleNamespace(points=self.points)


class KnowledgeDocumentTests(unittest.TestCase):
    def test_seed_corpus_is_utf8_source_checked_and_has_topic_coverage(self):
        raw = load_raw_documents(knowledge_ingestion.DEFAULT_DOCUMENTS_DIR)
        documents = validate_documents(raw, _settings())
        topics = {document["topic"] for document in documents}

        self.assertGreaterEqual(len(documents), 10)
        self.assertIn("acne", topics)
        self.assertIn("active-ingredients", topics)
        self.assertIn("pregnancy-and-lactation", topics)
        self.assertTrue(all(document["language"] == "vi" for document in documents))
        self.assertTrue(all(len(document["content_hash"]) == 64 for document in documents))
        self.assertTrue(all(document["sources"] for document in documents))

    def test_loader_supports_jsonl_and_text_with_metadata_sidecar(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "records.jsonl").write_text(
                json.dumps(_document(), ensure_ascii=False) + "\n",
                encoding="utf-8",
            )
            (root / "note.txt").write_text("Da cần được chăm sóc nhẹ nhàng.", encoding="utf-8")
            sidecar = _document()
            sidecar.pop("content")
            (root / "note.txt.metadata.json").write_text(
                json.dumps(sidecar, ensure_ascii=False),
                encoding="utf-8",
            )
            loaded = load_raw_documents(root)

        self.assertEqual(len(loaded), 2)
        self.assertTrue(any("Da dầu cần làm sạch" in item["content"] for item in loaded))

    def test_empty_unreviewed_or_untrusted_documents_are_rejected(self):
        for document in (
            _document(content=" \n "),
            _document(review_status="draft"),
            _document(sources=[{**_SOURCE, "source_url": "https://example.com/blog"}]),
            _document(safety_notes=""),
        ):
            with self.subTest(document=document):
                with self.assertRaises(KnowledgeDocumentError):
                    validate_documents([document], _settings())

    def test_declared_content_hash_must_match_document_body(self):
        with self.assertRaises(KnowledgeDocumentError):
            validate_documents(
                [_document(content_hash="0" * 64)],
                _settings(),
            )

    def test_production_requires_clinician_review(self):
        with self.assertRaises(KnowledgeDocumentError):
            validate_documents([_document()], _settings(environment="production"))
        with self.assertRaises(KnowledgeDocumentError):
            validate_documents(
                [_document(review_status="clinically_reviewed")],
                _settings(environment="production"),
            )

    def test_qdrant_configuration_requires_explicit_environment(self):
        variables = {
            "PYTHON_DOTENV_DISABLED": "1",
            "QDRANT_URL": "http://127.0.0.1:6333",
            "QDRANT_COLLECTION": "hoogi_skincare_vi",
            "QDRANT_ENVIRONMENT": "local",
            "QDRANT_EMBEDDING_MODEL": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        }
        with patch.dict("os.environ", variables, clear=True):
            settings = load_qdrant_settings()
            self.assertTrue(settings.is_safe_local_target)
        variables.pop("QDRANT_ENVIRONMENT")
        with patch.dict("os.environ", variables, clear=True):
            with self.assertRaises(QdrantConfigurationError):
                load_qdrant_settings()

    def test_fastembed_registry_reports_expected_dimension_without_loading_model(self):
        info = qdrant_search.get_embedding_model_info(DEFAULT_EMBEDDING_MODEL)
        self.assertEqual(info["dim"], 384)
        with self.assertRaises(QdrantEmbeddingError):
            qdrant_search.get_embedding_model_info("unconfigured/unknown-model")

    def test_chunking_is_stable_overlapping_and_preserves_vietnamese(self):
        long_content = " ".join(
            f"Câu số {index} mô tả chăm sóc da đúng cách."
            for index in range(1, 35)
        )
        document = _document(content=long_content)
        chunks = chunk_document(document)
        prepared = prepare_chunks([{
            **document,
            "content_hash": content_hash(long_content),
        }])

        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(chunk.split()) <= 75 for chunk in chunks))
        self.assertTrue(all("chăm sóc da" in chunk for chunk in chunks))
        self.assertTrue(any(
            set(chunks[index].split()[-10:]) & set(chunks[index + 1].split()[:10])
            for index in range(len(chunks) - 1)
        ))
        self.assertEqual(prepared[0]["point_id"], stable_point_id(document["document_id"], 0))
        self.assertNotEqual(content_hash(long_content), content_hash(long_content + "!"))


class KnowledgeIngestionTests(unittest.TestCase):
    def setUp(self):
        self.valid_documents = validate_documents([_document()], _settings())
        self.client = FakeQdrant()
        self.embedder = FakeEmbedder()

    def test_ingestion_uses_document_embedding_and_idempotent_ids(self):
        with patch.object(
            knowledge_ingestion,
            "get_embedding_model_info",
            return_value={"dim": 3},
        ), patch.object(knowledge_ingestion, "validate_collection"):
            first = ingest_documents(
                self.valid_documents,
                _settings(),
                client=self.client,
                embedder=self.embedder,
            )
            second = ingest_documents(
                self.valid_documents,
                _settings(),
                client=self.client,
                embedder=self.embedder,
            )

        ids_first = [point.id for point in self.client.upsert_calls[0]["points"]]
        ids_second = [point.id for point in self.client.upsert_calls[1]["points"]]
        self.assertEqual(first, second)
        self.assertEqual(ids_first, ids_second)
        self.assertEqual(len(ids_first), len(set(ids_first)))
        self.assertEqual(len(self.embedder.document_calls), 2)
        self.assertTrue(self.client.upsert_calls[0]["points"][0].payload["active"])

    def test_updated_shorter_document_deactivates_only_obsolete_chunks(self):
        self.client.points = [
            SimpleNamespace(id="old-tail", payload={"chunk_index": 4}),
        ]
        with patch.object(
            knowledge_ingestion,
            "get_embedding_model_info",
            return_value={"dim": 3},
        ), patch.object(knowledge_ingestion, "validate_collection"):
            ingest_documents(
                self.valid_documents,
                _settings(),
                client=self.client,
                embedder=self.embedder,
            )

        self.assertEqual(self.client.payload_updates[0]["points"], ["old-tail"])
        self.assertEqual(self.client.payload_updates[0]["payload"], {"active": False})

    def test_embedding_and_upsert_errors_are_explicit(self):
        with patch.object(
            knowledge_ingestion,
            "get_embedding_model_info",
            return_value={"dim": 3},
        ), patch.object(knowledge_ingestion, "validate_collection"):
            with self.assertRaises(KnowledgeIngestionError):
                ingest_documents(
                    self.valid_documents,
                    _settings(),
                    client=self.client,
                    embedder=FakeEmbedder(fail=True),
                )
            self.client.fail_upsert = True
            with self.assertRaises(KnowledgeIngestionError):
                ingest_documents(
                    self.valid_documents,
                    _settings(),
                    client=self.client,
                    embedder=self.embedder,
                )

    def test_bad_vector_dimension_and_unsafe_write_are_rejected(self):
        with patch.object(
            knowledge_ingestion,
            "get_embedding_model_info",
            return_value={"dim": 3},
        ), patch.object(knowledge_ingestion, "validate_collection"):
            with self.assertRaises(KnowledgeIngestionError):
                ingest_documents(
                    self.valid_documents,
                    _settings(),
                    client=self.client,
                    embedder=FakeEmbedder(vector=[0.1, 0.2]),
                )
        with self.assertRaises(QdrantConfigurationError):
            ingest_documents(
                self.valid_documents,
                _settings(environment="production"),
                client=self.client,
                embedder=self.embedder,
            )

    def test_production_write_requires_explicit_confirmation(self):
        clinical_documents = [
            {
                **self.valid_documents[0],
                "review_status": "clinically_reviewed",
            }
        ]
        settings = _settings(environment="production", url="https://qdrant.example.test")
        with patch.object(
            knowledge_ingestion,
            "get_embedding_model_info",
            return_value={"dim": 3},
        ), patch.object(knowledge_ingestion, "validate_collection"):
            with self.assertRaises(QdrantConfigurationError):
                ingest_documents(
                    clinical_documents,
                    settings,
                    client=self.client,
                    embedder=self.embedder,
                )


class RetrievalTests(unittest.TestCase):
    def setUp(self):
        self.settings = _settings()
        self.client = FakeQdrant(points=[_retrieval_item()])
        self.embedder = FakeEmbedder()
        self.resources_patch = patch.object(
            qdrant_search,
            "_get_qdrant_resources",
            return_value=(self.client, self.embedder, self.settings),
        )
        self.model_patch = patch.object(
            qdrant_search,
            "get_embedding_model_info",
            return_value={"dim": 3},
        )
        self.collection_patch = patch.object(qdrant_search, "validate_collection")
        self.resources_patch.start()
        self.model_patch.start()
        self.collection_patch.start()
        self.addCleanup(self.resources_patch.stop)
        self.addCleanup(self.model_patch.stop)
        self.addCleanup(self.collection_patch.stop)

    def test_vietnamese_query_uses_query_embedding_and_trusted_payload(self):
        results = search_skincare("Da dầu chăm sóc thế nào?")

        self.assertEqual(self.embedder.query_calls, ["Da dầu chăm sóc thế nào?"])
        self.assertEqual(results[0]["document_id"], "skin-types-observation")
        self.assertEqual(results[0]["source_name"], "AAD")
        query = self.client.query_calls[0]
        self.assertEqual(query["collection_name"], self.settings.collection)
        self.assertEqual(query["timeout"], 5)
        self.assertEqual(len(query["query"]), 3)

    def test_untrusted_or_empty_payloads_and_low_scores_are_filtered(self):
        self.client.points = [
            _retrieval_item(score=0.2),
            _retrieval_item(content="", score=0.9),
            _retrieval_item(source_url="https://example.com/fake", score=0.9),
            _retrieval_item(review_status="draft", score=0.9),
            _retrieval_item(active=False, score=0.9),
            SimpleNamespace(payload={"content": "thiếu metadata"}, score=0.9),
        ]

        self.assertEqual(search_skincare("mụn đầu đen"), [])

    def test_email_and_phone_are_removed_before_query_embedding(self):
        search_skincare("Tôi bị mụn, gọi 0901234567 hoặc mail a@b.com nhé")

        self.assertNotIn("0901234567", self.embedder.query_calls[0])
        self.assertNotIn("a@b.com", self.embedder.query_calls[0])

    def test_missing_collection_timeout_and_wrong_vector_dimensions_fail_safely(self):
        with patch.object(
            qdrant_search,
            "validate_collection",
            side_effect=QdrantCollectionNotFoundError("missing"),
        ):
            with self.assertRaises(QdrantCollectionNotFoundError):
                search_skincare("mụn")

        self.collection_patch.stop()
        with patch.object(qdrant_search, "validate_collection"):
            self.client.query_error = TimeoutError("timeout")
            with self.assertRaises(QdrantUnavailableError):
                search_skincare("mụn")

        self.client.query_error = None
        self.embedder.vector = [0.1, 0.2]
        with patch.object(qdrant_search, "validate_collection"):
            with self.assertRaises(QdrantEmbeddingError):
                search_skincare("mụn")

    def test_collection_dimension_and_metric_are_checked(self):
        self.client.collection_info.config.params.vectors.size = 2
        qdrant_search._validated_collections.clear()
        with self.assertRaises(QdrantCollectionError):
            validate_collection(self.client, self.settings, 3)
        self.client.collection_info.config.params.vectors.size = 3
        self.client.collection_info.config.params.vectors.distance = "Euclid"
        with self.assertRaises(QdrantCollectionError):
            validate_collection(self.client, self.settings, 3)


class RAGPipelineTests(unittest.TestCase):
    def setUp(self):
        self.orchestrator = Orchestrator()

    def test_skincare_intent_routes_to_knowledge_action_and_products_do_not(self):
        skincare = self.orchestrator.orchestrate(
            {"intent": "SKINCARE.ADVICE", "confidence": 0.9, "entities": {}},
            "Da dầu thì dưỡng ẩm thế nào?",
        )
        products = self.orchestrator.orchestrate(
            {"intent": "PRODUCT.SEARCH", "confidence": 0.9, "entities": {}},
            "Tìm kem chống nắng",
        )

        self.assertEqual(skincare["action"], "search_skincare_knowledge")
        self.assertEqual(skincare["tool_args"]["query"], "Da dầu thì dưỡng ẩm thế nào?")
        self.assertEqual(products["action"], "search_products")
        self.assertNotIn("search_skincare_knowledge", [a["action_type"] for a in products["actions"]])
        self.assertEqual(
            ACTION_TYPES["search_skincare_knowledge"]["tool_name"],
            "search_skincare_knowledge",
        )

    def test_product_search_does_not_call_qdrant(self):
        plan = self.orchestrator.orchestrate(
            {"intent": "PRODUCT.SEARCH", "confidence": 0.9, "entities": {}},
            "Tìm kem chống nắng",
        )
        with patch.object(
            executor_module,
            "search_catalog",
            return_value={"items": [], "product_type": None, "attributes": []},
        ), patch.object(executor_module, "search_skincare") as qdrant:
            result = Executor().execute(plan)

        self.assertEqual(result["status"], "success")
        qdrant.assert_not_called()

    def test_executor_and_response_generator_complete_grounded_skincare_flow(self):
        plan = self.orchestrator.orchestrate(
            {"intent": "SKINCARE.ADVICE", "confidence": 0.9, "entities": {}},
            "Da dầu có cần dưỡng ẩm không?",
        )
        retrieved = {
            "content": "Da dầu vẫn có thể cần dưỡng ẩm.",
            "score": 1.0,
            "document_id": "skin-types-observation",
            "title": "Quan sát loại da",
            "topic": "skin-types",
            "language": "vi",
            "metadata": {
                "review_status": "source_verified",
                "safety_notes": "Không chẩn đoán.",
            },
            "sources": [
                {
                    "source_name": "AAD",
                    "source_url": _SOURCE["source_url"],
                    "accessed_at": "2026-12-08",
                }
            ],
        }
        test_settings = SimpleNamespace(
            min_relevance_score=0.45,
            allowed_review_statuses=("source_verified", "clinically_reviewed"),
        )
        with patch.object(executor_module, "search_skincare", return_value=[retrieved]):
            execution = Executor().execute(plan)

        with patch.object(
            ResponseGenerator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
            return_value="Da dầu vẫn có thể cần dưỡng ẩm nhẹ.",
        ), patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=test_settings,
        ):
            reply, _ = asyncio.run(
                ResponseGenerator().generate(
                    intent="SKINCARE.ADVICE",
                    plan=plan,
                    execution_result=execution,
                    message=plan["tool_args"]["query"],
                    history=[],
                )
            )

        self.assertTrue(execution["actions"][0]["success"])
        self.assertIn("Da dầu vẫn có thể cần dưỡng ẩm", reply)
        self.assertIn(_SOURCE["source_url"], reply)
        self.assertIn("truy cập 2026-12-08", reply)

    def test_product_detail_does_not_call_qdrant(self):
        plan = self.orchestrator.orchestrate(
            {"intent": "PRODUCT.DETAIL", "confidence": 0.9, "entities": {}},
            "Cho mình xem chi tiết Cicaplast Baume B5",
        )
        with patch.object(
            executor_module,
            "search_products_for_detail",
            return_value=[],
        ), patch.object(executor_module, "search_skincare") as qdrant:
            Executor().execute(plan)

        qdrant.assert_not_called()

    def test_multi_action_partial_success_keeps_product_and_reports_rag_failure(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "PRODUCT.SEARCH",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": ["SKINCARE.ADVICE"],
            },
            "Tìm kem dưỡng cho da khô và hỏi cách dưỡng ẩm",
        )
        product = {"name": "Kem dưỡng mẫu", "price": 120000}
        with patch.object(
            executor_module,
            "search_catalog",
            return_value={"items": [product], "product_type": None, "attributes": []},
        ), patch.object(
            executor_module,
            "search_skincare",
            side_effect=executor_module.QdrantConfigurationError("not configured"),
        ):
            execution = Executor().execute(plan)
        reply, _ = asyncio.run(
            ResponseGenerator().generate(
                intent="PRODUCT.SEARCH",
                plan=plan,
                execution_result=execution,
                message=plan["tool_args"]["query"],
                history=[],
            )
        )

        self.assertEqual(execution["status"], "partial_success")
        self.assertIn("Kem dưỡng mẫu", reply)
        self.assertIn("kiến thức chăm sóc da", reply)

    def test_partial_auth_failure_remains_explicit(self):
        reply = ResponseGenerator._append_partial_notice(
            "Thông tin chăm sóc da đã truy xuất.",
            [{"action_type": "get_order", "error_code": "AUTH_REQUIRED"}],
        )
        self.assertIn("đăng nhập để tra cứu đơn hàng", reply)
        self.assertNotIn("chưa thể tải đơn hàng", reply)

    def test_failure_empty_result_and_synthesis_fallback_never_invent_sources(self):
        generator = ResponseGenerator()
        plan = {"tool_args": {"query": "Da dầu dưỡng ẩm?"}}
        with patch.dict("os.environ", {"GROQ_API_KEY": ""}), patch.object(
            generator,
            "_call_skincare_llm",
            new_callable=AsyncMock,
            return_value="",
        ) as llm, patch.object(
            response_generator_module,
            "load_qdrant_settings",
            return_value=SimpleNamespace(
                min_relevance_score=0.45,
                allowed_review_statuses=("source_verified", "clinically_reviewed"),
            ),
        ):
            empty_reply = asyncio.run(generator._generate_skincare_response([], plan))
            llm.assert_not_awaited()
            cited_reply = asyncio.run(
                generator._generate_skincare_response(
                    [
                        {
                            "content": "Da dầu vẫn có thể cần dưỡng ẩm.",
                            "score": 1.0,
                            "document_id": "skin-types-observation",
                            "title": "Quan sát loại da",
                            "topic": "skin-types",
                            "language": "vi",
                            "metadata": {
                                "review_status": "source_verified",
                                "safety_notes": "Không chẩn đoán.",
                            },
                            "sources": [
                                {
                                    "source_name": "AAD",
                                    "source_url": _SOURCE["source_url"],
                                    "accessed_at": "2026-12-08",
                                }
                            ],
                        }
                    ],
                    plan,
                )
            )

        llm.assert_awaited_once()
        self.assertIn("chưa tìm thấy tài liệu", empty_reply)
        self.assertIn(_SOURCE["source_url"], cited_reply)
        self.assertNotIn("example.com", cited_reply)

    def test_multi_intent_stays_within_two_actions(self):
        plan = self.orchestrator.orchestrate(
            {
                "intent": "SKINCARE.ADVICE",
                "confidence": 0.9,
                "entities": {},
                "secondary_intents": ["PRODUCT.SEARCH", "CLINIC.SERVICE"],
            },
            "Da khô và tìm kem dưỡng",
        )
        self.assertLessEqual(len(plan["actions"]), 2)
        self.assertEqual(plan["actions"][0]["action_type"], "search_skincare_knowledge")


if __name__ == "__main__":
    unittest.main()
