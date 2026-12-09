import asyncio
import json
import logging
import math
import os
import re
import unicodedata
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv
from groq import Groq

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
GROQ_MODEL_NAME = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
LOGGER = logging.getLogger("ai_service.intent_classifier")
LLM_TIMEOUT_SECONDS = 8.0
FAST_PATH_CONFIDENCE = 0.75
MIN_LLM_CONFIDENCE = 0.5

SUPPORTED_INTENTS = frozenset(
    {
        "GREETING",
        "PRODUCT.SEARCH",
        "PRODUCT.DETAIL",
        "PRODUCT.RECOMMEND",
        "SKINCARE.ADVICE",
        "SKINCARE.ROUTINE",
        "SKINCARE.CONCERN",
        "CLINIC.SERVICE",
        "ORDER.TRACK",
        "ORDER.CANCEL",
        "ORDER.RETURN",
        "FAQ.SHIPPING",
        "FAQ.POLICY",
        "FAQ.PAYMENT",
        "FAQ.GENERAL",
        "UNKNOWN",
    }
)
ENTITY_FIELDS = (
    "skin_type",
    "skin_concern",
    "product_category",
    "ingredient",
    "product_function",
    "brand",
)


def _strip_diacritics(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text)
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")


def _normalize_text(text: str) -> str:
    normalized = _strip_diacritics(str(text or "")).lower().replace("đ", "d")
    return re.sub(r"[^\w\s]", " ", normalized, flags=re.UNICODE).strip()


def _one_edit_apart(left: str, right: str) -> bool:
    if left == right:
        return False
    if abs(len(left) - len(right)) > 1:
        return False
    if len(left) > len(right):
        left, right = right, left

    left_index = right_index = differences = 0
    while left_index < len(left) and right_index < len(right):
        if left[left_index] == right[right_index]:
            left_index += 1
            right_index += 1
            continue
        differences += 1
        if differences > 1:
            return False
        if len(left) == len(right):
            left_index += 1
            right_index += 1
        else:
            right_index += 1
    if left_index < len(left) or right_index < len(right):
        differences += 1
    return differences == 1


def _phrase_matches(
    normalized_text: str,
    text_tokens: List[str],
    phrase: str,
    phrase_tokens: List[str],
) -> bool:
    if f" {phrase} " in f" {normalized_text} ":
        return True
    if not phrase_tokens or len(text_tokens) < len(phrase_tokens):
        return False

    for start in range(len(text_tokens) - len(phrase_tokens) + 1):
        window = text_tokens[start : start + len(phrase_tokens)]
        differences = 0
        for expected, actual in zip(phrase_tokens, window):
            if expected == actual:
                continue
            if (
                len(expected) < 5
                or len(actual) < 5
                or not _one_edit_apart(expected, actual)
                or SequenceMatcher(None, expected, actual).ratio() < 0.78
            ):
                differences = 2
                break
            differences += 1
            if differences > 1:
                break
        if differences == 1:
            return True
    return False


def _empty_config() -> Dict[str, Any]:
    return {"intents": {}, "entities": {}}


@lru_cache(maxsize=8)
def _load_language_config(language: str, config_dir: Path) -> Dict[str, Any]:
    path = config_dir / f"{language}_intents.json"
    try:
        with path.open(encoding="utf-8") as intent_file:
            data = json.load(intent_file)
        if not isinstance(data, dict) or data.get("version") != 1:
            raise ValueError("unsupported intent config version")

        raw_intents = data.get("intents")
        raw_entities = data.get("entities")
        if not isinstance(raw_intents, dict) or not isinstance(raw_entities, dict):
            raise ValueError("intent and entity sections must be objects")
        if "UNKNOWN" not in raw_intents:
            raise ValueError("UNKNOWN intent is required")

        intents: Dict[str, Dict[str, Any]] = {}
        for intent, config in raw_intents.items():
            if intent not in SUPPORTED_INTENTS or not isinstance(config, dict):
                raise ValueError(f"invalid intent entry: {intent}")
            keywords = config.get("keywords")
            weights = config.get("keyword_weights", {})
            if (
                not isinstance(keywords, list)
                or not all(isinstance(item, str) and item.strip() for item in keywords)
                or not isinstance(weights, dict)
            ):
                raise ValueError(f"invalid keywords for {intent}")

            normalized_keywords = []
            normalized_weights = {}
            for keyword in keywords:
                normalized = _normalize_text(keyword)
                if not normalized:
                    raise ValueError(f"empty normalized keyword for {intent}")
                normalized_keywords.append(
                    (normalized, normalized.split(), 1.0 + 0.22 * (len(normalized.split()) - 1))
                )
            for keyword, weight in weights.items():
                normalized = _normalize_text(keyword)
                if (
                    not normalized
                    or not isinstance(weight, (int, float))
                    or isinstance(weight, bool)
                    or not math.isfinite(float(weight))
                    or weight <= 0
                ):
                    raise ValueError(f"invalid keyword weight for {intent}")
                normalized_weights[normalized] = float(weight)
            intents[intent] = {
                "keywords": normalized_keywords,
                "weights": normalized_weights,
            }

        entities: Dict[str, List[Tuple[str, List[str]]]] = {}
        for field in ENTITY_FIELDS:
            raw_values = raw_entities.get(field)
            if not isinstance(raw_values, dict):
                raise ValueError(f"invalid entity section: {field}")
            values = []
            for canonical, aliases in raw_values.items():
                if (
                    not isinstance(canonical, str)
                    or not canonical.strip()
                    or not isinstance(aliases, list)
                    or not all(isinstance(alias, str) and alias.strip() for alias in aliases)
                ):
                    raise ValueError(f"invalid aliases for {field}")
                normalized_aliases = list(
                    dict.fromkeys(
                        _normalize_text(alias)
                        for alias in [canonical, *aliases]
                        if _normalize_text(alias)
                    )
                )
                values.append((canonical.strip(), normalized_aliases))
            entities[field] = values

        return {"intents": intents, "entities": entities}
    except (OSError, json.JSONDecodeError, TypeError, ValueError) as exc:
        LOGGER.warning(
            "Intent configuration unavailable for %s (%s); using empty keyword rules",
            language,
            type(exc).__name__,
        )
        return _empty_config()


def configured_entity_aliases(field: str, canonical_values: List[str]) -> List[str]:
    if field not in ENTITY_FIELDS or not canonical_values:
        return []
    wanted = {value.casefold() for value in canonical_values if isinstance(value, str)}
    aliases = []
    config_dir = Path(__file__).resolve().parent
    for language in ("vi", "en"):
        configured = _load_language_config(language, config_dir)["entities"].get(field, [])
        for canonical, values in configured:
            if canonical.casefold() in wanted:
                aliases.extend(values)
    return list(dict.fromkeys(aliases))


def _configured_entity_matches(
    normalized_text: str,
    configured_values: List[Tuple[str, List[str]]],
) -> List[str]:
    text_tokens = normalized_text.split()
    found = []
    for canonical, aliases in configured_values:
        if any(
            _phrase_matches(normalized_text, text_tokens, alias, alias.split())
            for alias in aliases
        ):
            found.append(canonical)
    return found


def _entity_is_negated(normalized_text: str, aliases: List[str]) -> bool:
    for alias in aliases:
        if not _phrase_matches(
            normalized_text,
            normalized_text.split(),
            alias,
            alias.split(),
        ):
            continue
        pattern = (
            r"\b(?:khong(?:\s+co)?(?:\s+chua)?|without|no"
            r"(?:\s+(?:contains?|with))?)\s+"
            + re.escape(alias)
            + r"\b"
        )
        if re.search(pattern, normalized_text):
            return True
    return False


def _one_or_many(values: List[str]) -> Any:
    unique_values = list(dict.fromkeys(values))
    if len(unique_values) == 1:
        return unique_values[0]
    return unique_values or None


def _parse_amount(amount_text: str, unit: str = "") -> Optional[float]:
    normalized = amount_text.replace(",", ".")
    if "." in normalized:
        left, right = normalized.split(".", 1)
        if len(right) == 3:
            normalized = left + right
    try:
        amount = float(normalized)
    except ValueError:
        return None

    unit = unit.lower()
    if unit in {"k", "nghin", "ngan"}:
        amount *= 1000
    elif unit in {"trieu", "m"}:
        amount *= 1000000
    return int(amount) if amount.is_integer() else amount


def _extract_budget_entities(text: str) -> Dict[str, Any]:
    normalized = _strip_diacritics(str(text or "")).lower().replace("đ", "d")
    amount = r"\d+(?:[.,]\d+)?"
    unit = r"(?:k|nghin|ngan|trieu|m|dong|d|vnd|usd|eur|dollars?)?"

    def has_vnd_unit(unit_text: str, amount_text: str) -> bool:
        return unit_text in {"k", "nghin", "ngan", "trieu", "m", "dong", "d", "vnd"} or bool(
            re.fullmatch(r"\d{1,3}[.,]\d{3}", amount_text)
        )

    range_match = re.search(
        rf"(?P<low>{amount})\s*(?P<low_unit>{unit})\s*(?:-|den|toi)\s*"
        rf"(?P<high>{amount})\s*(?P<high_unit>{unit})",
        normalized,
    )
    if range_match:
        if not (
            has_vnd_unit(
                range_match.group("low_unit"),
                range_match.group("low"),
            )
            or has_vnd_unit(
                range_match.group("high_unit"),
                range_match.group("high"),
            )
        ):
            return {
                "price_condition": "unit_unclear",
                "budget_parse_error": "unit_unclear",
            }
        low_unit = range_match.group("low_unit") or range_match.group("high_unit")
        high_unit = range_match.group("high_unit") or range_match.group("low_unit")
        if low_unit in {"usd", "eur", "dollar", "dollars"} or high_unit in {
            "usd",
            "eur",
            "dollar",
            "dollars",
        }:
            return {
                "price_condition": "unsupported_currency",
                "budget_parse_error": "unsupported_currency",
            }
        low = _parse_amount(range_match.group("low"), low_unit)
        high = _parse_amount(range_match.group("high"), high_unit)
        if low is not None and high is not None:
            if low > high:
                return {
                    "price_condition": "invalid_range",
                    "budget_parse_error": "invalid_range",
                }
            return {
                "budget_min": low,
                "budget_max": high,
                "price_condition": "between",
            }

    amount_match = re.search(rf"(?P<amount>{amount})\s*(?P<unit>{unit})", normalized)
    if not amount_match:
        return {}
    value = _parse_amount(amount_match.group("amount"), amount_match.group("unit"))
    if value is None:
        return {}

    before_amount = normalized[: amount_match.start()]
    after_amount = normalized[amount_match.end() :]
    condition = None
    if re.search(
        r"(?:duoi|toi da|nho hon|max|at most|under|below|<=|<)\s*[$€£]?\s*$",
        before_amount,
    ):
        condition = "at_most"
    elif re.search(
        r"(?:toi thieu|tren|tu|it nhat|min|minimum|at least|over|above|>=|>)\s*[$€£]?\s*$",
        before_amount,
    ):
        condition = "at_least"
    elif re.search(r"(?:khoang|tam|around|about)\s*$", before_amount):
        condition = "around"
    elif re.search(r"(?:ngan sach|budget|max)(?:\s+la)?\s*$", before_amount):
        condition = "at_most"

    if condition is None:
        return {}
    unit_text = amount_match.group("unit")
    if unit_text in {"usd", "eur", "dollar", "dollars"} or re.search(
        r"\b(?:usd|eur|dollars?)\b|[$€£]",
        before_amount + after_amount,
    ):
        return {
            "price_condition": "unsupported_currency",
            "budget_parse_error": "unsupported_currency",
        }
    if not has_vnd_unit(unit_text, amount_match.group("amount")):
        return {
            "price_condition": "unit_unclear",
            "budget_parse_error": "unit_unclear",
        }
    if condition == "around":
        return {
            "price_condition": "range_not_supported",
            "budget_parse_error": "range_not_supported",
        }
    if condition == "at_most":
        return {"budget_max": value, "price_condition": condition}
    if condition == "at_least":
        return {"budget_min": value, "price_condition": condition}
    return {}


def _is_order_id(candidate: str, allow_short_numeric: bool = False) -> bool:
    candidate = candidate.strip()
    if candidate.lower() in {"shop", "hoogi", "admin", "http", "https", "là", "số", "của"}:
        return False
    minimum_length = 1 if allow_short_numeric else 4
    if candidate.isdigit():
        return len(candidate) >= minimum_length
    return (
        len(candidate) >= 4
        and any(char.isdigit() for char in candidate)
        and any(char.isalpha() for char in candidate)
    )


def extract_entities(
    text: str,
    entity_config: Optional[Dict[str, List[Tuple[str, List[str]]]]] = None,
) -> Dict[str, Any]:
    raw_text = str(text or "")
    normalized = _normalize_text(raw_text)
    if entity_config is None:
        entity_config = _load_language_config(
            "vi", Path(__file__).resolve().parent
        )["entities"]

    entities: Dict[str, Any] = {}
    order_id_match = re.search(
        r"\b(?:"
        r"mã\s*(?:(?:đơn(?:\s*hàng)?|order)\s*)?"
        r"|(?:đơn(?:\s*hàng)?|order)\s*(?:(?:mã|id|no|number)\s*)?"
        r"|order\s*(?:id|no|number)\s*"
        r")\s*(?:(?:là|số|[:#-])\s*)*([A-Za-z0-9-]+)",
        raw_text,
        flags=re.IGNORECASE,
    )
    contextual_id = order_id_match.group(1).lstrip("#") if order_id_match else ""
    if _is_order_id(contextual_id, allow_short_numeric=True):
        entities["order_id"] = contextual_id
    else:
        for token in re.findall(r"(?<!\w)#?[A-Za-z0-9-]+", raw_text):
            candidate = token.lstrip("#")
            if token.startswith("#") and _is_order_id(candidate):
                entities["order_id"] = candidate
                break

    for field in ENTITY_FIELDS:
        configured_values = entity_config.get(field, [])
        matches = _configured_entity_matches(normalized, configured_values)
        if field in {"ingredient", "product_function"}:
            excluded = [
                canonical
                for canonical, aliases in configured_values
                if _entity_is_negated(normalized, aliases)
            ]
            excluded_set = set(excluded)
            positive_matches = [
                value for value in matches if value not in excluded_set
            ]
            exclusion_field = (
                "excluded_ingredient"
                if field == "ingredient"
                else "excluded_product_function"
            )
            exclusion_value = _one_or_many(excluded)
            if exclusion_value is not None:
                entities[exclusion_field] = exclusion_value
            matches = positive_matches
        value = _one_or_many(matches)
        if value is not None:
            entities[field] = value

    categories = entities.get("product_category")
    if categories:
        # Preserve the legacy field while exposing the more precise category field.
        entities["product_name"] = categories[0] if isinstance(categories, list) else categories
    entities.update(_extract_budget_entities(raw_text))
    return entities


def _redact_classifier_text(text: str) -> str:
    redacted = re.sub(
        r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
        "[redacted]",
        str(text or ""),
        flags=re.IGNORECASE,
    )
    redacted = re.sub(
        r"(?i)((?:mã\s*(?:(?:đơn(?:\s*hàng)?|order)\s*)?"
        r"|(?:đơn(?:\s*hàng)?|order)\s*(?:(?:mã|id|no|number)\s*)?)"
        r"(?:là|số|[:#-])?\s*)[A-Z0-9-]*\d[A-Z0-9-]*",
        r"\1[redacted]",
        redacted,
    )
    redacted = re.sub(
        r"(?<!\w)(?=[A-Z0-9-]{8,}(?!\w))(?=[A-Z0-9-]*\d)[A-Z0-9-]+(?!\w)",
        "[redacted]",
        redacted,
        flags=re.I,
    )
    redacted = re.sub(
        r"(?<!\w)(?:\+?84|0)[\d .()-]{7,}\d(?!\w)",
        "[redacted]",
        redacted,
    )
    return redacted


def _safe_history(history: Any) -> List[Dict[str, str]]:
    if not isinstance(history, list):
        return []
    safe_messages = []
    for entry in history[-4:]:
        if not isinstance(entry, dict):
            continue
        role = entry.get("role")
        content = entry.get("content")
        if role in {"user", "assistant"} and isinstance(content, str) and content.strip():
            safe_messages.append(
                {"role": role, "content": _redact_classifier_text(content.strip())[:300]}
            )
    return safe_messages


async def _llm_fallback_intent(
    text: str,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        LOGGER.info("Groq intent fallback skipped because GROQ_API_KEY is not configured")
        return {"intent": "UNKNOWN", "confidence": 0.0}

    try:
        client = Groq(
            api_key=groq_key,
            timeout=LLM_TIMEOUT_SECONDS,
            max_retries=0,
        )
        allowed_intents = ", ".join(sorted(SUPPORTED_INTENTS))
        system_prompt = (
            "Phân loại ý định cho trợ lý HOOGI. Chỉ trả JSON hợp lệ với hai trường "
            '"intent" và "confidence". intent bắt buộc thuộc danh sách: '
            f"{allowed_intents}. confidence là điểm heuristic từ 0 đến 1, không phải "
            "xác suất. Chỉ phân loại nội dung đã nêu; không suy diễn thông tin da. "
            'Ví dụ: {"intent":"UNKNOWN","confidence":0.0}'
        )
        user_content = json.dumps(
            {
                "recent_history": _safe_history(history),
                "message": _redact_classifier_text(text),
            },
            ensure_ascii=False,
        )
        try:
            completion = await asyncio.to_thread(
                client.chat.completions.create,
                model=GROQ_MODEL_NAME,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                temperature=0.1,
                max_tokens=120,
            )
        finally:
            client.close()
        content = completion.choices[0].message.content if completion.choices else ""
        content = re.sub(
            r"^\s*```(?:json)?\s*|\s*```\s*$",
            "",
            content or "",
            flags=re.IGNORECASE,
        )
        data = json.loads(content)
        if not isinstance(data, dict):
            raise ValueError("LLM response must be a JSON object")

        intent = str(data.get("intent", "UNKNOWN")).strip().upper()
        confidence = data.get("confidence")
        if (
            intent not in SUPPORTED_INTENTS
            or isinstance(confidence, bool)
            or not isinstance(confidence, (int, float))
            or not math.isfinite(float(confidence))
            or not 0 <= float(confidence) <= 1
        ):
            return {"intent": "UNKNOWN", "confidence": 0.0}
        confidence = min(float(confidence), 0.9)
        return {"intent": intent, "confidence": confidence}
    except Exception as exc:
        LOGGER.warning("Groq intent fallback failed (%s)", type(exc).__name__)
        return {"intent": "UNKNOWN", "confidence": 0.0}


class IntentResult:
    def __init__(
        self,
        intent: str,
        confidence: float,
        entities: Optional[Dict[str, Any]] = None,
        secondary_intents: Optional[List[str]] = None,
    ):
        self.intent = intent
        self.confidence = float(confidence)
        self.entities = entities or {}
        self.secondary_intents = secondary_intents or []

    def to_dict(self):
        return {
            "intent": self.intent,
            "confidence": self.confidence,
            "entities": self.entities,
            "secondary_intents": self.secondary_intents,
        }


class IntentClassifier:
    def __init__(self, config_dir: Optional[Path] = None):
        self.config_dir = Path(config_dir or Path(__file__).resolve().parent)
        self.configs = {
            language: _load_language_config(language, self.config_dir)
            for language in ("vi", "en")
        }

    @staticmethod
    def _score_intents(
        text: str,
        intent_config: Dict[str, Dict[str, Any]],
    ) -> Dict[str, float]:
        normalized = _normalize_text(text)
        text_tokens = normalized.split()
        scores: Dict[str, float] = {}
        for intent, config in intent_config.items():
            score = 0.0
            for phrase, phrase_tokens, default_weight in config["keywords"]:
                if _phrase_matches(normalized, text_tokens, phrase, phrase_tokens):
                    score += config["weights"].get(phrase, default_weight)
            if score:
                scores[intent] = score
        return scores

    @staticmethod
    def _has_explicit_product_search_cue(
        text: str,
        config: Dict[str, Any],
    ) -> bool:
        normalized = _normalize_text(text)
        text_tokens = normalized.split()
        category_aliases = {
            alias
            for _, aliases in config["entities"].get("product_category", [])
            for alias in aliases
        }
        search_config = config["intents"].get("PRODUCT.SEARCH", {})
        return any(
            phrase not in category_aliases
            and _phrase_matches(normalized, text_tokens, phrase, phrase_tokens)
            for phrase, phrase_tokens, _ in search_config.get("keywords", [])
        )

    @staticmethod
    def _heuristic_confidence(top_score: float, margin: float) -> float:
        """Return a normalized heuristic score, not a calibrated probability."""
        score_component = min(top_score, 3.0)
        margin_component = min(max(margin, 0.0), 1.0)
        return round(min(0.99, 0.5 + 0.12 * score_component + 0.2 * margin_component), 4)

    async def run(self, processed: Any) -> IntentResult:
        if isinstance(processed, dict):
            text = (
                processed.get("message")
                or processed.get("cleaned_text")
                or processed.get("raw_message", "")
            )
            raw_text = processed.get("raw_message") or text
            language = processed.get("language", "vi")
            history = processed.get("history", [])
        elif hasattr(processed, "message"):
            text = processed.message
            raw_text = getattr(processed, "raw_message", text)
            language = getattr(processed, "language", "vi")
            history = getattr(processed, "history", [])
        else:
            text = str(processed)
            raw_text = text
            language = "vi"
            history = []

        language = "en" if str(language).lower().startswith("en") else "vi"
        config = self.configs[language]
        entities = extract_entities(raw_text, config["entities"])
        scores = self._score_intents(text, config["intents"])
        ranked = sorted(scores.items(), key=lambda item: (-item[1], item[0]))
        primary_intent = ranked[0][0] if ranked else "UNKNOWN"
        top_score = ranked[0][1] if ranked else 0.0
        second_score = ranked[1][1] if len(ranked) > 1 else 0.0
        margin = top_score - second_score
        confidence = self._heuristic_confidence(top_score, margin)

        competing = second_score > 0 and (
            margin < 0.45 or second_score / max(top_score, 0.001) >= 0.72
        )
        needs_llm = (
            primary_intent == "UNKNOWN"
            or confidence < FAST_PATH_CONFIDENCE
            or competing
        )

        if needs_llm:
            llm_result = await _llm_fallback_intent(text, history)
            if llm_result["intent"] != "UNKNOWN" or primary_intent == "UNKNOWN":
                primary_intent = llm_result["intent"]
                confidence = llm_result["confidence"]
        service_request = (
            language == "vi"
            and bool(re.search(r"\bdich vu\b", _normalize_text(text)))
            and not entities.get("product_category")
            and not re.search(r"\b(?:san pham|mua hang)\b", _normalize_text(text))
        )
        if service_request and primary_intent in {"PRODUCT.SEARCH", "CLINIC.SERVICE", "UNKNOWN"}:
            primary_intent = "CLINIC.SERVICE"
        usage_question = (
            language == "vi"
            and bool(entities.get("skin_concern") or entities.get("skin_type"))
            and bool(re.search(r"\b(?:co dung|dung duoc)\b", _normalize_text(text)))
            and bool(re.search(r"\b(?:duoc khong|khong|duoc ko)\b", _normalize_text(text)))
            and not self._has_explicit_product_search_cue(text, config)
        )
        if usage_question and primary_intent in {"PRODUCT.SEARCH", "SKINCARE.CONCERN", "SKINCARE.ADVICE", "UNKNOWN"}:
            primary_intent = "SKINCARE.ADVICE"
        secondary_intents = []
        if primary_intent != "UNKNOWN":
            secondary_intents = [
                intent
                for intent, score in ranked
                if intent != primary_intent
                and score >= 0.9
                and score >= top_score * 0.2
                and not (
                    service_request
                    and intent in {"SKINCARE.CONCERN", "SKINCARE.ADVICE", "SKINCARE.ROUTINE"}
                    and not re.search(r"\b(?:tu van|cham soc the nao|routine)\b", _normalize_text(text))
                )
                and not (
                    intent == "PRODUCT.SEARCH"
                    and service_request
                )
                and not (
                    intent == "PRODUCT.SEARCH"
                    and primary_intent
                    in {"SKINCARE.ADVICE", "SKINCARE.ROUTINE", "SKINCARE.CONCERN"}
                    and (not entities.get("product_category") or usage_question)
                )
                and not (
                    intent == "PRODUCT.SEARCH"
                    and primary_intent == "PRODUCT.DETAIL"
                    and not self._has_explicit_product_search_cue(text, config)
                )
            ]

        return IntentResult(
            intent=primary_intent,
            confidence=confidence,
            entities=entities,
            secondary_intents=secondary_intents,
        )

    def classify(self, message: str) -> str:
        scores = self._score_intents(message, self.configs["vi"]["intents"])
        return max(scores, key=scores.get) if scores else "UNKNOWN"
