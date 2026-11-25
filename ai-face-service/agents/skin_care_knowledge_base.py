import json
import re
import unicodedata
from pathlib import Path
from typing import Any


_TOKEN_PATTERN = re.compile(r"[a-z0-9]+")
_DEFAULT_KNOWLEDGE_BASE = (
    Path(__file__).resolve().parents[1]
    / "knowledge_base"
    / "skin_care_guidelines.json"
)


class SkinCareKnowledgeBase:
    """Read-only retriever over manually curated, local dermatology resources."""

    def __init__(self, path: str | Path = _DEFAULT_KNOWLEDGE_BASE) -> None:
        with Path(path).open("r", encoding="utf-8") as knowledge_file:
            data = json.load(knowledge_file)
        if not isinstance(data, dict):
            raise ValueError("Knowledge base phải là một JSON object.")

        sources = data.get("sources")
        chunks = data.get("chunks")
        if not isinstance(sources, list) or not isinstance(chunks, list):
            raise ValueError("Knowledge base phải có sources và chunks.")

        self._sources: dict[str, dict[str, Any]] = {}
        for source in sources:
            if not isinstance(source, dict) or not self._valid_source(source):
                raise ValueError("Metadata nguồn trong knowledge base không hợp lệ.")
            if source["id"] in self._sources:
                raise ValueError("ID nguồn trong knowledge base bị trùng.")
            self._sources[source["id"]] = source

        self._chunks: list[dict[str, Any]] = []
        chunk_ids = set()
        for chunk in chunks:
            if (
                not isinstance(chunk, dict)
                or not isinstance(chunk.get("id"), str)
                or not isinstance(chunk.get("source_id"), str)
                or chunk["source_id"] not in self._sources
                or not isinstance(chunk.get("content"), str)
                or not isinstance(chunk.get("keywords"), list)
                or not all(isinstance(item, str) for item in chunk["keywords"])
            ):
                raise ValueError("Chunk trong knowledge base không hợp lệ.")
            if chunk["id"] in chunk_ids:
                raise ValueError("ID chunk trong knowledge base bị trùng.")
            chunk_ids.add(chunk["id"])
            self._chunks.append(chunk)

    def retrieve(
        self,
        fusion_result: dict[str, Any],
        limit: int = 6,
    ) -> list[dict[str, Any]]:
        if not isinstance(fusion_result, dict) or limit < 1:
            return []

        query_parts: list[str] = []
        findings = fusion_result.get("top_findings")
        if isinstance(findings, list):
            query_parts.extend(
                finding["name"]
                for finding in findings
                if isinstance(finding, dict)
                and isinstance(finding.get("name"), str)
            )

        source_summary = fusion_result.get("source_summary")
        if isinstance(source_summary, dict):
            acne = source_summary.get("acne")
            if isinstance(acne, dict) and isinstance(acne.get("total"), int):
                if acne["total"] > 0:
                    query_parts.extend(("acne", "mụn"))

            skin_attributes = source_summary.get("skin_attributes")
            if isinstance(skin_attributes, dict):
                attributes = skin_attributes.get("top_attributes")
                if isinstance(attributes, list):
                    query_parts.extend(
                        attribute["name"]
                        for attribute in attributes
                        if isinstance(attribute, dict)
                        and isinstance(attribute.get("name"), str)
                    )

        query_terms = set(self._tokens(" ".join(query_parts)))
        if not query_terms:
            return []

        ranked_chunks: list[tuple[float, int, dict[str, Any]]] = []
        for index, chunk in enumerate(self._chunks):
            score = 0.0
            for keyword in chunk["keywords"]:
                keyword_terms = set(self._tokens(keyword))
                if keyword_terms and keyword_terms.issubset(query_terms):
                    score += 1.0 + 0.25 * (len(keyword_terms) - 1)
            if score > 0:
                ranked_chunks.append((score, index, chunk))

        ranked_chunks.sort(key=lambda result: (-result[0], result[1]))
        matches = []
        for _, _, chunk in ranked_chunks[:limit]:
            matches.append(
                {
                    "chunk_id": chunk["id"],
                    "topic": chunk["topic"],
                    "content": chunk["content"],
                    "source": self._public_source(chunk["source_id"]),
                }
            )
        return matches

    def citations_for(self, source_ids: list[str]) -> list[dict[str, Any]]:
        citations = []
        seen = set()
        for source_id in source_ids:
            if source_id in self._sources and source_id not in seen:
                citations.append(self._public_source(source_id))
                seen.add(source_id)
        return citations

    def _public_source(self, source_id: str) -> dict[str, Any]:
        source = self._sources[source_id]
        return {
            key: source[key]
            for key in (
                "id",
                "title",
                "organization",
                "publication_date",
                "date_note",
                "last_updated",
                "kb_reviewed_at",
                "origin",
                "url",
            )
        }

    @staticmethod
    def _tokens(value: str) -> list[str]:
        normalized = unicodedata.normalize("NFKD", value.casefold())
        ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
        return _TOKEN_PATTERN.findall(ascii_text)

    @staticmethod
    def _valid_source(source: dict[str, Any]) -> bool:
        required_text = (
            "id",
            "title",
            "organization",
            "last_updated",
            "kb_reviewed_at",
            "origin",
            "url",
        )
        if not all(
            isinstance(source.get(field), str) and source[field].strip()
            for field in required_text
        ):
            return False
        publication_date = source.get("publication_date")
        return publication_date is None or (
            isinstance(publication_date, str) and bool(publication_date.strip())
        )
