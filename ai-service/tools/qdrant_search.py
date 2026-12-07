import logging
import os
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(AI_SERVICE_DIR / ".env")
load_dotenv(AI_SERVICE_DIR.parent / ".env")

logger = logging.getLogger("ai_service.qdrant")
DEFAULT_EMBEDDING_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

_client = None
_embedder = None
_client_lock = threading.Lock()


def _get_qdrant_resources():
    global _client, _embedder
    url = os.getenv("QDRANT_URL", "").strip()
    collection_name = os.getenv("QDRANT_COLLECTION", "").strip()
    if not url or not collection_name:
        return None

    if _client is not None and _embedder is not None:
        return _client, _embedder, collection_name

    with _client_lock:
        if _client is None or _embedder is None:
            from fastembed import TextEmbedding
            from qdrant_client import QdrantClient

            model_name = os.getenv(
                "QDRANT_EMBEDDING_MODEL",
                DEFAULT_EMBEDDING_MODEL,
            ).strip()
            _client = QdrantClient(
                url=url,
                api_key=os.getenv("QDRANT_API_KEY") or None,
                timeout=float(os.getenv("QDRANT_TIMEOUT_SECONDS", "5")),
            )
            _embedder = TextEmbedding(model_name=model_name)
        return _client, _embedder, collection_name


def search_skincare(query: str, limit: int = 5) -> Optional[List[Dict[str, Any]]]:
    resources = _get_qdrant_resources()
    if resources is None:
        return None
    client, embedder, collection_name = resources

    query_text = str(query or "").strip()
    if not query_text:
        return []

    query_vector = next(embedder.query_embed(query_text))
    result = client.query_points(
        collection_name=collection_name,
        query=query_vector.tolist(),
        limit=max(1, min(int(limit), 20)),
        with_payload=True,
    )

    items = []
    for point in result.points:
        payload = point.payload or {}
        product = payload.get("product")
        if isinstance(product, dict):
            payload = {**payload, **product}
        item = dict(payload)
        item.setdefault("score", point.score)
        if not any(item.get(key) for key in ("name", "product_name", "title")):
            item["name"] = item.get("name") or item.get("productName") or "Sản phẩm"
        items.append(item)
    return items
