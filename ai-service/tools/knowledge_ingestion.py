import argparse
import hashlib
import json
import logging
import math
import re
import unicodedata
import uuid
from pathlib import Path
from tools.qdrant_config import (
    QdrantConfigurationError,
    QdrantSettings,
    is_trusted_source_url,
    is_valid_iso_date,
    load_qdrant_settings,
)
from tools.qdrant_search import (
    QdrantCollectionError,
    QdrantCollectionNotFoundError,
    create_embedder,
    get_embedding_model_info,
    validate_collection,
)

logger = logging.getLogger("ai_service.knowledge_ingestion")
DEFAULT_DOCUMENTS_DIR = Path(__file__).resolve().parents[1] / "knowledge_base" / "documents"
MAX_CHUNK_WORDS = 75
CHUNK_OVERLAP_WORDS = 10
MIN_CHUNK_WORDS = 8
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")
_WHITESPACE = re.compile(r"[ \t\f\v]+")
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class KnowledgeDocumentError(ValueError):
    pass


class KnowledgeIngestionError(RuntimeError):
    pass


def _clean_text(value: str) -> str:
    normalized = unicodedata.normalize("NFC", value)
    normalized = _CONTROL_CHARACTERS.sub("", normalized)
    normalized = "\n".join(
        _WHITESPACE.sub(" ", line).strip()
        for line in normalized.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    )
    return re.sub(r"\n{3,}", "\n\n", normalized).strip()


def _read_json_documents(path: Path) -> list[dict]:
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        raise KnowledgeDocumentError(
            f"Could not read UTF-8 knowledge file: {path.name}"
        ) from exc
    try:
        value = json.loads(text)
    except json.JSONDecodeError as exc:
        raise KnowledgeDocumentError(
            f"Invalid JSON in knowledge file: {path.name}"
        ) from exc
    if isinstance(value, dict) and isinstance(value.get("documents"), list):
        value = value["documents"]
    if isinstance(value, dict):
        value = [value]
    if not isinstance(value, list) or any(not isinstance(item, dict) for item in value):
        raise KnowledgeDocumentError(
            f"Knowledge JSON must contain a document object or array: {path.name}"
        )
    return value


def _read_jsonl_documents(path: Path) -> list[dict]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as exc:
        raise KnowledgeDocumentError(
            f"Could not read UTF-8 knowledge file: {path.name}"
        ) from exc
    documents = []
    for line_number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        try:
            value = json.loads(line)
        except json.JSONDecodeError as exc:
            raise KnowledgeDocumentError(
                f"Invalid JSONL at {path.name}:{line_number}"
            ) from exc
        if not isinstance(value, dict):
            raise KnowledgeDocumentError(
                f"JSONL record must be an object at {path.name}:{line_number}"
            )
        documents.append(value)
    return documents


def _read_text_document(path: Path) -> dict:
    sidecar = path.with_suffix(path.suffix + ".metadata.json")
    if not sidecar.is_file():
        raise KnowledgeDocumentError(
            f"Text/Markdown document requires metadata sidecar: {sidecar.name}"
        )
    try:
        content = path.read_text(encoding="utf-8")
        metadata = json.loads(sidecar.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise KnowledgeDocumentError(
            f"Could not read UTF-8 document and metadata: {path.name}"
        ) from exc
    if not isinstance(metadata, dict):
        raise KnowledgeDocumentError(
            f"Metadata sidecar must contain an object: {sidecar.name}"
        )
    return {**metadata, "content": content}


def load_raw_documents(documents_dir: Path) -> list[dict]:
    if not documents_dir.is_dir():
        raise KnowledgeDocumentError("Knowledge documents directory does not exist.")
    documents = []
    for path in sorted(documents_dir.rglob("*")):
        if not path.is_file() or path.name.endswith(".metadata.json"):
            continue
        suffix = path.suffix.lower()
        if suffix == ".json":
            documents.extend(_read_json_documents(path))
        elif suffix == ".jsonl":
            documents.extend(_read_jsonl_documents(path))
        elif suffix in {".txt", ".md", ".markdown"}:
            documents.append(_read_text_document(path))
    return documents


def content_hash(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def validate_documents(
    raw_documents: list[dict],
    settings: QdrantSettings,
) -> list[dict]:
    if not raw_documents:
        raise KnowledgeDocumentError("No knowledge documents were found.")
    validated = []
    seen_ids = set()
    for index, raw_document in enumerate(raw_documents, start=1):
        if not isinstance(raw_document, dict):
            raise KnowledgeDocumentError(f"Document {index} must be an object.")
        document = dict(raw_document)
        for field in ("document_id", "title", "content", "category", "topic", "language"):
            value = document.get(field)
            if not isinstance(value, str) or not value.strip():
                raise KnowledgeDocumentError(
                    f"Document {index} is missing required field: {field}."
                )
            document[field] = _clean_text(value)
        document_id = document["document_id"]
        if document_id in seen_ids:
            raise KnowledgeDocumentError(f"Duplicate document_id: {document_id}.")
        seen_ids.add(document_id)
        document["content"] = _clean_text(document["content"])
        if not document["content"]:
            raise KnowledgeDocumentError(f"Document {document_id} has empty content.")
        computed_hash = content_hash(document["content"])
        declared_hash = document.get("content_hash")
        if declared_hash is not None and declared_hash != computed_hash:
            raise KnowledgeDocumentError(
                f"Document {document_id} content_hash does not match its content."
            )
        if document["language"].lower() != "vi":
            raise KnowledgeDocumentError(
                f"Document {document_id} must be written in Vietnamese."
            )
        document["language"] = "vi"
        review_status = document.get("review_status")
        if review_status not in settings.allowed_review_statuses:
            raise KnowledgeDocumentError(
                f"Document {document_id} is not approved for this environment."
            )
        if not is_valid_iso_date(document.get("reviewed_at")):
            raise KnowledgeDocumentError(
                f"Document {document_id} has no valid reviewed_at date."
            )
        if not isinstance(document.get("evidence_level"), str) or not document[
            "evidence_level"
        ].strip():
            raise KnowledgeDocumentError(
                f"Document {document_id} is missing evidence_level."
            )
        if not isinstance(document.get("version"), str) or not document["version"].strip():
            raise KnowledgeDocumentError(f"Document {document_id} is missing version.")
        if review_status == "clinically_reviewed" and (
            not isinstance(document.get("clinical_reviewer"), str)
            or not document["clinical_reviewer"].strip()
            or not is_valid_iso_date(document.get("clinical_reviewed_at"))
        ):
            raise KnowledgeDocumentError(
                f"Document {document_id} lacks clinical review attribution."
            )
        safety_notes = document.get("safety_notes")
        if not isinstance(safety_notes, str) or not safety_notes.strip():
            raise KnowledgeDocumentError(
                f"Document {document_id} is missing safety_notes."
            )
        sources = document.get("sources")
        if not isinstance(sources, list) or not sources:
            raise KnowledgeDocumentError(
                f"Document {document_id} must have at least one source."
            )
        normalized_sources = []
        for source in sources:
            if (
                not isinstance(source, dict)
                or not isinstance(source.get("source_name"), str)
                or not source["source_name"].strip()
                or not is_trusted_source_url(source.get("source_url"))
                or not is_valid_iso_date(source.get("accessed_at"))
            ):
                raise KnowledgeDocumentError(
                    f"Document {document_id} has an invalid or unverified source."
                )
            normalized_sources.append(
                {
                    "source_name": source["source_name"].strip(),
                    "source_url": source["source_url"].strip(),
                    "accessed_at": source["accessed_at"],
                }
            )
        document["sources"] = normalized_sources
        document["review_status"] = review_status
        document["content_hash"] = computed_hash
        validated.append(document)
    return validated


def _split_long_segment(segment: str) -> list[str]:
    words = segment.split()
    if len(words) <= MAX_CHUNK_WORDS:
        return [segment]
    clauses = re.split(r"(?<=[,;:])\s+", segment)
    result = []
    current = []
    for clause in clauses:
        clause_words = clause.split()
        if len(clause_words) > MAX_CHUNK_WORDS:
            if current:
                result.append(" ".join(current))
                current = []
            for start in range(0, len(clause_words), MAX_CHUNK_WORDS):
                result.append(" ".join(clause_words[start : start + MAX_CHUNK_WORDS]))
        elif current and len(current) + len(clause_words) > MAX_CHUNK_WORDS:
            result.append(" ".join(current))
            current = clause_words
        else:
            current.extend(clause_words)
    if current:
        result.append(" ".join(current))
    return result


def chunk_document(document: dict) -> list[str]:
    segments = []
    for paragraph in document["content"].split("\n"):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        for segment in _SENTENCE_SPLIT.split(paragraph):
            segment = segment.strip()
            if segment:
                segments.extend(_split_long_segment(segment))

    chunks = []
    current = []
    for segment in segments:
        segment_words = segment.split()
        if current and len(current) + len(segment_words) > MAX_CHUNK_WORDS:
            chunks.append(" ".join(current))
            current = chunks[-1].split()[-CHUNK_OVERLAP_WORDS:]
        while len(current) + len(segment_words) > MAX_CHUNK_WORDS:
            available = MAX_CHUNK_WORDS - len(current)
            current.extend(segment_words[:available])
            segment_words = segment_words[available:]
            chunks.append(" ".join(current))
            current = chunks[-1].split()[-CHUNK_OVERLAP_WORDS:]
        current.extend(segment_words)
    if current:
        chunks.append(" ".join(current))
    if len(chunks) > 1 and len(chunks[-1].split()) < MIN_CHUNK_WORDS:
        chunks[-2] = f"{chunks[-2]} {chunks[-1]}".strip()
        chunks.pop()
    return [chunk for chunk in chunks if chunk.strip()]


def stable_point_id(document_id: str, chunk_index: int) -> str:
    return str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"hoogi-skincare:{document_id}:{chunk_index}",
        )
    )


def prepare_chunks(documents: list[dict]) -> list[dict]:
    chunks = []
    for document in documents:
        document_chunks = chunk_document(document)
        for index, content in enumerate(document_chunks):
            chunks.append(
                {
                    "point_id": stable_point_id(document["document_id"], index),
                    "document_id": document["document_id"],
                    "chunk_index": index,
                    "content": content,
                    "title": document["title"],
                    "category": document["category"],
                    "topic": document["topic"],
                    "language": document["language"],
                    "sources": document["sources"],
                    "review_status": document["review_status"],
                    "reviewed_at": document["reviewed_at"],
                    "clinical_reviewer": document.get("clinical_reviewer"),
                    "clinical_reviewed_at": document.get("clinical_reviewed_at"),
                    "evidence_level": document["evidence_level"],
                    "safety_notes": document["safety_notes"],
                    "version": document["version"],
                    "content_hash": document["content_hash"],
                    "chunk_count": len(document_chunks),
                }
            )
    return chunks


def _get_qdrant_client(settings: QdrantSettings):
    try:
        from qdrant_client import QdrantClient
    except ImportError as exc:
        raise KnowledgeIngestionError(
            "qdrant-client is required to apply knowledge ingestion."
        ) from exc
    try:
        return QdrantClient(
            url=settings.url,
            api_key=settings.api_key,
            timeout=settings.timeout_seconds,
        )
    except Exception as exc:
        raise KnowledgeIngestionError(
            "Qdrant client could not be initialized."
        ) from exc


def _create_local_collection(client, settings: QdrantSettings, dimension: int):
    if not settings.is_safe_local_target:
        raise QdrantConfigurationError(
            "Collection creation is allowed only for a loopback local/test Qdrant."
        )
    from qdrant_client.http.models import Distance, VectorParams

    try:
        client.create_collection(
            collection_name=settings.collection,
            vectors_config=VectorParams(size=dimension, distance=Distance.COSINE),
        )
    except Exception as exc:
        raise KnowledgeIngestionError(
            "Local Qdrant collection could not be created."
        ) from exc


def _deactivate_stale_chunks(client, settings: QdrantSettings, documents, chunks):
    from qdrant_client.http.models import FieldCondition, Filter, MatchValue

    new_counts = {}
    for chunk in chunks:
        new_counts[chunk["document_id"]] = chunk["chunk_count"]
    for document in documents:
        document_id = document["document_id"]
        scroll_filter = Filter(
            must=[
                FieldCondition(
                    key="document_id",
                    match=MatchValue(value=document_id),
                ),
                FieldCondition(key="active", match=MatchValue(value=True)),
            ]
        )
        offset = None
        stale_ids = []
        while True:
            points, offset = client.scroll(
                collection_name=settings.collection,
                scroll_filter=scroll_filter,
                limit=256,
                offset=offset,
                with_payload=["chunk_index"],
                with_vectors=False,
            )
            stale_ids.extend(
                point.id
                for point in points
                if isinstance((getattr(point, "payload", None) or {}).get("chunk_index"), int)
                and point.payload["chunk_index"] >= new_counts[document_id]
            )
            if offset is None:
                break
        for start in range(0, len(stale_ids), 256):
            client.set_payload(
                collection_name=settings.collection,
                payload={"active": False},
                points=stale_ids[start : start + 256],
            )


def ingest_documents(
    documents: list[dict],
    settings: QdrantSettings,
    client=None,
    embedder=None,
    create_collection: bool = False,
    confirm_production_write: bool = False,
) -> dict[str, int]:
    if settings.environment == "production" and not confirm_production_write:
        raise QdrantConfigurationError(
            "Production ingestion requires explicit write confirmation."
        )
    if settings.environment in {"local", "test"} and not settings.is_safe_local_target:
        raise QdrantConfigurationError(
            "Ingestion is restricted to loopback local/test Qdrant endpoints."
        )
    if settings.environment == "production" and create_collection:
        raise QdrantConfigurationError(
            "Production collection creation is not supported."
        )
    eligible = validate_documents(documents, settings)
    chunks = prepare_chunks(eligible)
    if not chunks:
        raise KnowledgeDocumentError("No approved knowledge chunks were produced.")
    model_info = get_embedding_model_info(settings.embedding_model)
    dimension = model_info["dim"]
    client = client or _get_qdrant_client(settings)
    try:
        validate_collection(client, settings, dimension)
    except QdrantCollectionNotFoundError:
        if not create_collection:
            raise
        _create_local_collection(client, settings, dimension)
        validate_collection(client, settings, dimension)
    except QdrantCollectionError:
        raise
    embedder = embedder or create_embedder(settings.embedding_model)

    try:
        vectors = list(embedder.embed([chunk["content"] for chunk in chunks]))
    except Exception as exc:
        raise KnowledgeIngestionError(
            "FastEmbed document embedding failed."
        ) from exc
    if len(vectors) != len(chunks):
        raise KnowledgeIngestionError("FastEmbed returned an unexpected vector count.")
    try:
        from qdrant_client.http.models import PointStruct
    except ImportError as exc:
        raise KnowledgeIngestionError(
            "qdrant-client is required to apply knowledge ingestion."
        ) from exc

    points = []
    for chunk, vector in zip(chunks, vectors):
        values = vector.tolist() if hasattr(vector, "tolist") else list(vector)
        if (
            len(values) != dimension
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(float(value))
                for value in values
            )
        ):
            raise KnowledgeIngestionError(
                "FastEmbed returned a vector with invalid dimensions or values."
            )
        payload = {
            key: value
            for key, value in chunk.items()
            if key not in {"point_id", "chunk_index", "chunk_count"}
            and value is not None
        }
        payload.update(
            {
                "chunk_index": chunk["chunk_index"],
                "chunk_count": chunk["chunk_count"],
                "active": True,
            }
        )
        points.append(
            PointStruct(
                id=chunk["point_id"],
                vector=[float(value) for value in values],
                payload=payload,
            )
        )
    try:
        client.upsert(
            collection_name=settings.collection,
            points=points,
            wait=True,
        )
        _deactivate_stale_chunks(client, settings, eligible, chunks)
    except Exception as exc:
        raise KnowledgeIngestionError(
            "Qdrant knowledge upsert failed."
        ) from exc
    return {
        "documents": len(eligible),
        "chunks": len(chunks),
        "points_upserted": len(points),
    }


def _build_parser():
    parser = argparse.ArgumentParser(
        description="Validate or ingest the reviewed Vietnamese skincare corpus."
    )
    parser.add_argument(
        "--documents-dir",
        type=Path,
        default=DEFAULT_DOCUMENTS_DIR,
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Embed and write approved points to the configured Qdrant collection.",
    )
    parser.add_argument(
        "--create-local-collection",
        action="store_true",
        help="Create the collection only on loopback local/test Qdrant if missing.",
    )
    parser.add_argument(
        "--confirm-production-write",
        action="store_true",
        help="Explicitly allow upserting clinically reviewed documents in production.",
    )
    return parser


def main(argv=None) -> int:
    args = _build_parser().parse_args(argv)
    if args.create_local_collection and not args.apply:
        raise SystemExit("--create-local-collection requires --apply.")
    try:
        settings = load_qdrant_settings()
        documents = validate_documents(
            load_raw_documents(args.documents_dir),
            settings,
        )
        chunks = prepare_chunks(documents)
        if not args.apply:
            print(
                f"Validated {len(documents)} approved documents and "
                f"{len(chunks)} deterministic chunks; no Qdrant connection or writes."
            )
            return 0
        result = ingest_documents(
            documents,
            settings,
            create_collection=args.create_local_collection,
            confirm_production_write=args.confirm_production_write,
        )
        print(
            f"Ingested {result['documents']} documents into "
            f"{result['points_upserted']} Qdrant points."
        )
        return 0
    except (KnowledgeDocumentError, KnowledgeIngestionError, QdrantConfigurationError,
            QdrantCollectionError) as exc:
        logger.error("Knowledge ingestion stopped (%s)", type(exc).__name__)
        print(f"Knowledge ingestion stopped: {exc}")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
