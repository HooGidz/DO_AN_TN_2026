import re
import unicodedata
from typing import Any, Dict, List, Optional

from memory.chat_history import chat_memory


MAX_HISTORY_MESSAGES = 10
_ALLOWED_PUNCTUATION = frozenset(".,!?-#%/+():;&'\"@=_")
_FOLLOW_UP_PATTERN = re.compile(
    r"\b(?:"
    r"loai nay|loai do|cai nay|cai do|san pham nay|san pham do|sp nay|"
    r"loai thu (?:nhat|nhi|hai|ba|tu|bon|nam|sau|bay|tam|chin|muoi|[0-9]+)|"
    r"cai thu (?:nhat|nhi|hai|ba|tu|bon|nam|sau|bay|tam|chin|muoi|[0-9]+)|"
    r"thu (?:nhat|nhi|hai|ba|tu|bon|nam|sau|bay|tam|chin|muoi|[0-9]+)|"
    r"re hon|gia thap hon|thap hon|con loai nao|"
    r"the (?:first|second|third|fourth|fifth) one|"
    r"(?:first|second|third|fourth|fifth) one|"
    r"the other one|that one|this one|cheaper|lower price|less expensive"
    r")\b"
)


def _fold_diacritics(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text)
    without_marks = "".join(
        character
        for character in decomposed
        if unicodedata.category(character) != "Mn"
    )
    return without_marks.replace("đ", "d").replace("Đ", "d").lower()


def _expand_abbreviations(text: str) -> str:
    replacements = {
        "sp": "sản phẩm",
        "ko": "không",
        "dc": "được",
        "đc": "được",
        "mik": "mình",
        "mih": "mình",
    }
    for abbreviation, replacement in replacements.items():
        text = re.sub(
            rf"(?<!\w){re.escape(abbreviation)}(?!\w)",
            replacement,
            text,
            flags=re.IGNORECASE,
        )

    def replace_contextual_k(match: re.Match) -> str:
        preceding_word = re.search(r"(\w+)\s*$", text[: match.start()])
        if preceding_word and preceding_word.group(1).casefold() == "vitamin":
            return match.group(0)
        return "không"

    text = re.sub(
        r"(?<!\w)k(?=\s*(?:$|[?!.,;:]))",
        replace_contextual_k,
        text,
    )
    return re.sub(
        r"(?<!\w)k(?=\s+(?:có|cần|dùng|bị|hợp|muốn)\b)",
        "không",
        text,
    )


def _normalize_message(message: str) -> str:
    normalized = unicodedata.normalize("NFC", message)
    cleaned_characters = []
    for character in normalized:
        category = unicodedata.category(character)
        if character.isspace():
            cleaned_characters.append(" ")
        elif (
            character.isalnum()
            or category.startswith("M")
            or category == "Sc"
            or character in _ALLOWED_PUNCTUATION
        ):
            cleaned_characters.append(character)
        else:
            cleaned_characters.append(" ")

    cleaned = re.sub(r"\s+", " ", "".join(cleaned_characters)).strip()
    return _expand_abbreviations(cleaned).lower()


def _detect_language(normalized_message: str) -> str:
    words = set(_fold_diacritics(normalized_message).split())
    english_indicators = {
        "hello", "hi", "hey", "i", "you", "my", "your", "want", "need",
        "what", "how", "can", "please", "the", "for", "and", "is", "do",
        "with", "skin", "track", "order", "product", "search", "recommend",
        "price", "shipping", "delivery", "have", "which",
    }
    vietnamese_indicators = {
        "xin", "chao", "gia", "tim", "don", "hang", "mua", "toi", "minh",
        "shop", "con", "khong", "san", "pham", "da", "dau", "mun", "kem",
        "co", "can", "muon",
    }
    english_matches = len(words.intersection(english_indicators))
    vietnamese_matches = len(words.intersection(vietnamese_indicators))
    return "en" if english_matches >= 2 and english_matches > vietnamese_matches else "vi"


def _is_follow_up_candidate(normalized_message: str) -> bool:
    return bool(_FOLLOW_UP_PATTERN.search(_fold_diacritics(normalized_message)))


class ProcessedInput:
    def __init__(
        self,
        session_id: str,
        raw_message: str,
        message: str,
        language: str,
        customer_id: Optional[str],
        history: List[Dict[str, str]],
        context: Optional[Dict[str, Any]] = None,
    ):
        self.session_id = session_id
        self.original_message = raw_message
        self.raw_message = raw_message
        self.normalized_message = message
        self.message = message
        self.language = language
        self.customer_id = customer_id
        self.history = history
        self.context = context or {}

    def __getitem__(self, key):
        return getattr(self, key)

    def get(self, key, default=None):
        return getattr(self, key, default)

    def to_dict(self):
        return {
            "session_id": self.session_id,
            "original_message": self.original_message,
            "normalized_message": self.normalized_message,
            "raw_message": self.raw_message,
            "message": self.message,
            "language": self.language,
            "customer_id": self.customer_id,
            "history": self.history,
            "context": self.context,
        }


class InputProcessor:
    def process(
        self,
        session_id: str,
        message: str,
        customer_id: Optional[str] = None,
        history: Optional[List[Dict[str, Any]]] = None,
    ) -> ProcessedInput:
        clean_session_id = str(session_id or "default_session").strip() or "default_session"
        original_message = str(message or "")
        normalized_message = _normalize_message(original_message)

        valid_history = []
        source_history = (
            chat_memory.get_history(clean_session_id)
            if history is None
            else history
        )
        for entry in source_history:
            if not isinstance(entry, dict):
                continue
            role = entry.get("role")
            content = entry.get("content")
            if role in {"user", "assistant"} and isinstance(content, str) and content.strip():
                valid_history.append({"role": role, "content": content})
        history = valid_history[-MAX_HISTORY_MESSAGES:]

        has_assistant_context = any(
            entry["role"] == "assistant" for entry in history
        )
        context = {
            "history_available": bool(history),
            "has_assistant_context": has_assistant_context,
            "history_message_count": len(history),
            "follow_up_candidate": _is_follow_up_candidate(normalized_message),
        }

        return ProcessedInput(
            session_id=clean_session_id,
            raw_message=original_message,
            message=normalized_message,
            language=_detect_language(normalized_message),
            customer_id=customer_id,
            history=history,
            context=context,
        )
