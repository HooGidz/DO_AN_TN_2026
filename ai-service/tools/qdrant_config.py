import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
DEFAULT_EMBEDDING_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
DEFAULT_MIN_RELEVANCE_SCORE = 0.45
TRUSTED_SOURCE_HOSTS = (
    "aad.org",
    "dermnetnz.org",
    "nhs.uk",
    "medlineplus.gov",
)


class QdrantConfigurationError(ValueError):
    pass


@dataclass(frozen=True)
class QdrantSettings:
    url: str
    collection: str
    api_key: str | None
    embedding_model: str
    timeout_seconds: float
    min_relevance_score: float
    environment: str

    @property
    def allowed_review_statuses(self):
        if self.environment == "production":
            return ("clinically_reviewed",)
        return ("source_verified", "clinically_reviewed")

    @property
    def is_safe_local_target(self):
        parsed = urlparse(self.url)
        return (
            self.environment in {"local", "test"}
            and parsed.scheme == "http"
            and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        )


def is_trusted_source_url(value):
    if not isinstance(value, str):
        return False
    parsed = urlparse(value.strip())
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
    ):
        return False
    host = parsed.hostname.lower().rstrip(".")
    return any(
        host == domain or host.endswith("." + domain)
        for domain in TRUSTED_SOURCE_HOSTS
    )


def is_valid_iso_date(value):
    if not isinstance(value, str):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def load_qdrant_settings() -> QdrantSettings:
    load_dotenv(AI_SERVICE_DIR / ".env")
    load_dotenv(AI_SERVICE_DIR.parent / ".env")

    url = os.getenv("QDRANT_URL", "").strip()
    collection = os.getenv("QDRANT_COLLECTION", "").strip()
    environment = os.getenv("QDRANT_ENVIRONMENT", "").strip().lower()
    if not url:
        raise QdrantConfigurationError("QDRANT_URL is not configured.")
    if not collection:
        raise QdrantConfigurationError("QDRANT_COLLECTION is not configured.")
    parsed = urlparse(url)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username
        or parsed.password
    ):
        raise QdrantConfigurationError("QDRANT_URL must be a valid HTTP(S) URL.")
    if environment not in {"local", "test", "production"}:
        raise QdrantConfigurationError(
            "QDRANT_ENVIRONMENT must be local, test, or production."
        )

    model = os.getenv("QDRANT_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip()
    if not model:
        raise QdrantConfigurationError("QDRANT_EMBEDDING_MODEL cannot be empty.")
    try:
        timeout = float(os.getenv("QDRANT_TIMEOUT_SECONDS", "5"))
        relevance = float(
            os.getenv(
                "QDRANT_MIN_RELEVANCE_SCORE",
                str(DEFAULT_MIN_RELEVANCE_SCORE),
            )
        )
    except ValueError as exc:
        raise QdrantConfigurationError(
            "Qdrant timeout and relevance score must be numeric."
        ) from exc
    if not 0 < timeout <= 120:
        raise QdrantConfigurationError(
            "QDRANT_TIMEOUT_SECONDS must be greater than 0 and at most 120."
        )
    if not -1 <= relevance <= 1:
        raise QdrantConfigurationError(
            "QDRANT_MIN_RELEVANCE_SCORE must be between -1 and 1."
        )

    return QdrantSettings(
        url=url,
        collection=collection,
        api_key=os.getenv("QDRANT_API_KEY", "").strip() or None,
        embedding_model=model,
        timeout_seconds=timeout,
        min_relevance_score=relevance,
        environment=environment,
    )
