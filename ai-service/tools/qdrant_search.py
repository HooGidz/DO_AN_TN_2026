import logging
import math
import re
import threading
from typing import Any

from tools.qdrant_config import (
    QdrantConfigurationError,
    QdrantSettings,
    is_trusted_source_url,
    is_valid_iso_date,
    load_qdrant_settings,
)

logger = logging.getLogger("ai_service.qdrant")


class QdrantSearchError(RuntimeError):
    pass


class QdrantDependencyError(QdrantSearchError):
    pass


class QdrantCollectionError(QdrantSearchError):
    pass


class QdrantCollectionNotFoundError(QdrantCollectionError):
    pass


class QdrantEmbeddingError(QdrantSearchError):
    pass


class QdrantUnavailableError(QdrantSearchError):
    pass


_client = None
_embedder = None
_resource_settings = None
_client_lock = threading.Lock()
_validated_collections = set()


def _close_client(client) -> None:
    try:
        client.close()
    except Exception as exc:
        logger.warning("Qdrant client close failed (%s)", type(exc).__name__)
        raise QdrantUnavailableError(
            "Qdrant client could not be closed."
        ) from exc


def close_qdrant_client() -> None:
    global _client, _embedder, _resource_settings
    with _client_lock:
        if _client is not None:
            _close_client(_client)
        _client = None
        _embedder = None
        _resource_settings = None
        _validated_collections.clear()


def get_embedding_model_info(model_name: str) -> dict:
    try:
        from fastembed import TextEmbedding
    except ImportError as exc:
        raise QdrantDependencyError(
            "FastEmbed is required for skincare knowledge retrieval."
        ) from exc

    try:
        models = TextEmbedding.list_supported_models()
    except Exception as exc:
        raise QdrantEmbeddingError(
            "FastEmbed model registry could not be loaded."
        ) from exc
    for model in models:
        if isinstance(model, dict) and model.get("model") == model_name:
            dimension = model.get("dim")
            if isinstance(dimension, int) and dimension > 0:
                return model
    raise QdrantEmbeddingError(
        "Configured embedding model is not present in the FastEmbed registry."
    )


def create_embedder(model_name: str):
    try:
        from fastembed import TextEmbedding
    except ImportError as exc:
        raise QdrantDependencyError(
            "FastEmbed is required for skincare knowledge retrieval."
        ) from exc
    get_embedding_model_info(model_name)
    try:
        return TextEmbedding(model_name=model_name)
    except Exception as exc:
        raise QdrantEmbeddingError(
            "Configured FastEmbed model could not be initialized."
        ) from exc


def _settings_signature(settings: QdrantSettings):
    return (
        settings.url,
        settings.collection,
        settings.embedding_model,
        settings.timeout_seconds,
        settings.environment,
        settings.api_key,
    )


def _get_qdrant_resources(settings: QdrantSettings | None = None):
    global _client, _embedder, _resource_settings
    settings = settings or load_qdrant_settings()
    signature = _settings_signature(settings)
    if (
        _client is not None
        and _embedder is not None
        and _resource_settings == signature
    ):
        return _client, _embedder, settings

    with _client_lock:
        if (
            _client is not None
            and _embedder is not None
            and _resource_settings == signature
        ):
            return _client, _embedder, settings
        if _client is not None:
            _close_client(_client)
            _client = None
            _embedder = None
            _resource_settings = None
            _validated_collections.clear()
        try:
            from qdrant_client import QdrantClient
        except ImportError as exc:
            raise QdrantDependencyError(
                "qdrant-client is required for skincare knowledge retrieval."
            ) from exc
        try:
            client = QdrantClient(
                url=settings.url,
                api_key=settings.api_key,
                timeout=settings.timeout_seconds,
            )
        except Exception as exc:
            raise QdrantUnavailableError(
                "Qdrant client could not be initialized."
            ) from exc
        try:
            embedder = create_embedder(settings.embedding_model)
        except Exception:
            try:
                _close_client(client)
            except QdrantUnavailableError:
                logger.warning("Qdrant client cleanup failed after embedder error")
            raise
        _client, _embedder, _resource_settings = client, embedder, signature
        _validated_collections.clear()
        return _client, _embedder, settings


def _collection_vector_size_and_distance(collection_info):
    try:
        vectors = collection_info.config.params.vectors
    except AttributeError as exc:
        raise QdrantCollectionError(
            "Qdrant collection vector configuration is unavailable."
        ) from exc
    if isinstance(vectors, dict):
        raise QdrantCollectionError(
            "Named Qdrant vectors are not supported for the skincare collection."
        )
    size = getattr(vectors, "size", None)
    distance = getattr(vectors, "distance", None)
    distance_name = str(getattr(distance, "value", distance)).lower()
    if not isinstance(size, int) or size <= 0 or distance_name != "cosine":
        raise QdrantCollectionError(
            "Skincare collection must use a single cosine vector."
        )
    return size, distance_name


def validate_collection(client, settings: QdrantSettings, expected_dimension: int):
    cache_key = (settings.url, settings.collection, expected_dimension)
    if cache_key in _validated_collections:
        return
    try:
        collection_info = client.get_collection(settings.collection)
    except Exception as exc:
        status_code = getattr(exc, "status_code", None)
        response = getattr(exc, "response", None)
        if status_code is None and response is not None:
            status_code = getattr(response, "status_code", None)
        if status_code == 404:
            raise QdrantCollectionNotFoundError(
                "Configured Qdrant collection does not exist."
            ) from exc
        raise QdrantUnavailableError(
            "Qdrant collection could not be checked."
        ) from exc
    actual_dimension, _ = _collection_vector_size_and_distance(collection_info)
    if actual_dimension != expected_dimension:
        raise QdrantCollectionError(
            "Qdrant collection vector dimension does not match the embedding model."
        )
    _validated_collections.add(cache_key)


def _valid_sources(payload: dict) -> list[dict[str, str]]:
    sources = payload.get("sources")
    if not isinstance(sources, list):
        return []
    valid = []
    for source in sources:
        if not isinstance(source, dict):
            continue
        name = source.get("source_name")
        url = source.get("source_url")
        accessed_at = source.get("accessed_at")
        if (
            isinstance(name, str)
            and name.strip()
            and is_trusted_source_url(url)
            and is_valid_iso_date(accessed_at)
        ):
            valid.append(
                {
                    "source_name": name.strip(),
                    "source_url": url.strip(),
                    "accessed_at": accessed_at,
                }
            )
    return valid


def _normalize_point(point, allowed_review_statuses) -> dict[str, Any] | None:
    payload = getattr(point, "payload", None)
    score = getattr(point, "score", None)
    if (
        not isinstance(payload, dict)
        or not isinstance(payload.get("content"), str)
        or not payload["content"].strip()
        or payload.get("language") != "vi"
        or payload.get("review_status") not in allowed_review_statuses
        or payload.get("active") is not True
        or isinstance(score, bool)
        or not isinstance(score, (int, float))
        or not math.isfinite(float(score))
    ):
        return None
    sources = _valid_sources(payload)
    if not sources:
        return None
    document_id = payload.get("document_id")
    title = payload.get("title")
    topic = payload.get("topic")
    if not all(
        isinstance(value, str) and value.strip()
        for value in (document_id, title, topic)
    ):
        return None
    metadata = {
        key: payload[key]
        for key in (
            "category",
            "evidence_level",
            "safety_notes",
            "version",
            "content_hash",
            "review_status",
            "reviewed_at",
            "clinical_reviewer",
            "clinical_reviewed_at",
        )
        if key in payload
    }
    return {
        "content": payload["content"].strip(),
        "score": float(score),
        "document_id": document_id.strip(),
        "title": title.strip(),
        "source_name": sources[0]["source_name"],
        "source_url": sources[0]["source_url"],
        "sources": sources,
        "topic": topic.strip(),
        "language": "vi",
        "metadata": metadata,
    }


def search_skincare(query: str, limit: int = 5) -> list[dict[str, Any]]:
    query_text = query.strip() if isinstance(query, str) else ""
    query_text = re.sub(r"\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b", " ", query_text)
    query_text = re.sub(r"(?<!\w)(?:\+?\d[\d ()-]{7,}\d)(?!\w)", " ", query_text)
    query_text = re.sub(r"\s+", " ", query_text).strip()
    if not query_text or len(query_text) > 1000:
        return []
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise ValueError("Retrieval limit must be an integer.")
    result_limit = max(1, min(limit, 5))

    try:
        client, embedder, settings = _get_qdrant_resources()
        model_info = get_embedding_model_info(settings.embedding_model)
        dimension = model_info["dim"]
        validate_collection(client, settings, dimension)
        query_embeddings = embedder.query_embed(query_text)
        query_vector = next(iter(query_embeddings))
        vector = (
            query_vector.tolist()
            if hasattr(query_vector, "tolist")
            else list(query_vector)
        )
        if (
            len(vector) != dimension
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(float(value))
                for value in vector
            )
        ):
            raise QdrantEmbeddingError(
                "Query embedding does not match the configured model."
            )
        from qdrant_client.http.models import (
            FieldCondition,
            Filter,
            MatchAny,
            MatchValue,
        )

        query_filter = Filter(
            must=[
                FieldCondition(key="language", match=MatchValue(value="vi")),
                FieldCondition(
                    key="review_status",
                    match=MatchAny(any=list(settings.allowed_review_statuses)),
                ),
                FieldCondition(key="active", match=MatchValue(value=True)),
            ]
        )
        response = client.query_points(
            collection_name=settings.collection,
            query=vector,
            query_filter=query_filter,
            limit=result_limit,
            with_payload=True,
            timeout=max(1, math.ceil(settings.timeout_seconds)),
        )
    except QdrantConfigurationError:
        raise
    except QdrantSearchError:
        raise
    except Exception as exc:
        logger.warning("Skincare retrieval failed (%s)", type(exc).__name__)
        raise QdrantUnavailableError(
            "Skincare knowledge is temporarily unavailable."
        ) from exc

    items = []
    for point in getattr(response, "points", []):
        item = _normalize_point(point, settings.allowed_review_statuses)
        if item is not None and item["score"] >= settings.min_relevance_score:
            items.append(item)
    return items
