import asyncio
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from groq import Groq

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
GROQ_MODEL_NAME = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()

VI_KEYWORDS: Dict[str, List[str]] = {
    "GREETING": [
        "xin chào", "chào", "alo", "chào bạn", "hello", "hi", "hey", "chào buổi", "chào admin"
    ],
    "PRODUCT.SEARCH": [
        "tìm", "tìm kiếm", "có không", "còn không", "có bán", "muốn mua", "giá", "sản phẩm",
        "mua", "đặt", "kiếm", "tương tự", "giống", "cần", "shop có", "bên này có", "có hàng",
        "còn hàng", "hết hàng chưa", "còn size", "có màu", "loại", "dòng", "model",
        "srm", "chống nắng", "tẩy trang", "dưỡng ẩm", "micellar", "cleanser",
        "moisturizer", "sunscreen", "serum", "toner", "mặt nạ", "dầu gội"
    ],
    "PRODUCT.DETAIL": [
        "chi tiết", "thông số", "xem kỹ", "thông tin", "cụ thể", "mô tả", "spec",
        "đặc điểm", "tính năng", "chất liệu", "kích thước", "size", "màu sắc", "xuất xứ",
        "thành phần", "dung tích", "ml",
        "công dụng", "chất kem", "thương hiệu", "hãng", "hạn sử dụng", "hsd", "dùng cho da gì"
    ],
    "PRODUCT.RECOMMEND": [
        "gợi ý", "nên mua gì", "hot trend", "phổ biến", "recommend",
        "trending", "mới nhất", "best seller", "top", "tốt nhất", "hay nhất", "đáng mua",
        "nên dùng gì", "tư vấn da", "da dầu", "da khô", "da mụn", "da nhạy cảm", "da hỗn hợp", "mụn ẩn",
        "mụn viêm", "mụn sưng", "mụn đỏ", "mụn đầu đen", "thâm nám", "thâm mụn",
        "tàn nhang", "nám da", "đốm nâu", "lão hóa", "chống nhăn", "lỗ chân lông",
        "da nhờn", "da hỗn hợp", "sáng da", "trắng da", "đều màu da", "phục hồi",
        "hàng rào bảo vệ da", "bán chạy", "đề xuất"
    ],
    "CLINIC.SERVICE": [
        "dịch vụ", "đặt lịch", "lịch hẹn", "khám da", "soi da", "clinic",
        "bác sĩ", "điều trị", "liệu trình", "chăm sóc da"
    ],
    "ORDER.TRACK": [
        "tra cứu", "kiểm tra", "đơn hàng", "ở đâu", "tình trạng", "tracking", "giao hàng",
        "ship", "vận chuyển", "đã giao chưa", "khi nào nhận", "bao giờ về", "đến chưa",
        "bao giờ tới", "mã đơn"
    ],
    "ORDER.CANCEL": [
        "hủy đơn", "không mua nữa", "huỷ đơn", "cancel", "không muốn", "đổi ý", "không lấy"
    ],
    "ORDER.RETURN": [
        "đổi trả", "hoàn tiền", "bảo hành", "trả hàng", "return", "refund", "warranty",
        "đổi hàng", "lỗi", "hư", "sai", "không đúng","kích ứng", "dị ứng", "hàng lỗi", "bể vỡ", "hư hỏng", "giao sai"
    ]
}

EN_KEYWORDS: Dict[str, List[str]] = {
    "GREETING": ["hello", "hi", "hey", "greetings", "good morning", "good afternoon", "start"],
    "PRODUCT.SEARCH": ["find", "search", "have", "buy", "price", "product", "item", "looking for", "stock", "available"],
    "PRODUCT.DETAIL": ["detail", "specification", "info", "description", "feature", "material", "size", "color"],
    "PRODUCT.RECOMMEND": ["recommend", "best", "top", "popular", "trending", "suggestion", "best seller"],
    "ORDER.TRACK": ["track", "order", "shipping", "delivery", "where", "status", "package"],
    "ORDER.CANCEL": ["cancel", "stop order", "don't want"],
    "ORDER.RETURN": ["return", "refund", "warranty", "exchange", "damaged", "broken"]
}

class IntentResult:
    def __init__(self, intent: str, confidence: int, entities: Optional[Dict[str, Any]] = None):
        self.intent = intent
        self.confidence = confidence
        self.entities = entities or {}

    def to_dict(self):
        return {
            "intent": self.intent,
            "confidence": self.confidence,
            "entities": self.entities,
        }

def _match_score(text: str, phrases: List[str]) -> int:
    score = 0
    text_lower = text.lower()
    for phrase in phrases:
        if phrase in text_lower:
            score += text_lower.count(phrase)
    return score

def extract_entities(text: str) -> Dict[str, Any]:
    entities = {}
    order_id_match = re.search(
        r"\b(?:"
        r"mã\s*(?:(?:đơn(?:\s*hàng)?|order)\s*)?"
        r"|(?:đơn(?:\s*hàng)?|order)\s*mã\s*"
        r"|order\s*(?:id|no|number)\s*"
        r")"
        r"\s*(?:(?:là|số|[:#-])\s*)*([A-Za-z0-9-]+)",
        text,
        flags=re.IGNORECASE,
    )
    contextual_id = order_id_match.group(1).lstrip("#") if order_id_match else ""
    if _is_order_id(contextual_id, allow_short_numeric=True):
        entities["order_id"] = contextual_id
    else:
        for token in re.findall(r"(?<!\w)#?[A-Za-z0-9-]+", text):
            candidate = token.lstrip("#")
            if _is_order_id(candidate):
                entities["order_id"] = candidate
                break

    skin_types = [
        "da dầu", "da khô", "da nhạy cảm", "da hỗn hợp", "mụn ẩn",
        "mụn viêm", "thâm mụn", "nám", "lão hóa", "oily skin",
        "dry skin", "sensitive skin", "combination skin",
    ]
    found_skin = [st for st in skin_types if st in text.lower()]
    if found_skin:
        entities["skin_type"] = found_skin[0]

    product_terms = [
        "kem chống nắng", "sữa rửa mặt", "tẩy trang", "toner", "serum",
        "mặt nạ", "kem dưỡng", "sunscreen", "cleanser", "moisturizer",
    ]
    found_prod = [pt for pt in product_terms if pt in text.lower()]
    if found_prod:
        entities["product_name"] = found_prod[0]

    return entities


def _is_order_id(candidate: str, allow_short_numeric: bool = False) -> bool:
    candidate = candidate.strip()
    if candidate.lower() in {"shop", "HOOGI", "admin", "http", "https", "là", "số", "của"}:
        return False
    minimum_length = 1 if allow_short_numeric else 4
    if candidate.isdigit():
        return len(candidate) >= minimum_length
    return (
        len(candidate) >= 4
        and any(char.isdigit() for char in candidate)
        and any(char.isalpha() for char in candidate)
    )


async def _llm_fallback_intent(text: str) -> Dict[str, Any]:
    try:
        groq_key = os.getenv("GROQ_API_KEY", "").strip()
        if not groq_key:
            print("[IntentClassifier] GROQ_API_KEY is not configured; returning UNKNOWN.")
            return {"intent": "UNKNOWN", "confidence": 0, "entities": {}}
        client = Groq(api_key=groq_key)
        system_prompt = """
Bạn là bộ phân loại ý định (Intent Classifier) cho trợ lý AI thương mại điện tử và da liễu HOOGI.
Phân tích câu thoại của người dùng. Chỉ trả về một JSON hợp lệ, không markdown,
theo cấu trúc này. intent phải là một trong các giá trị:
GREETING, PRODUCT.SEARCH, PRODUCT.DETAIL, PRODUCT.RECOMMEND, CLINIC.SERVICE,
ORDER.TRACK, ORDER.CANCEL, ORDER.RETURN, UNKNOWN.
{
  "intent": "UNKNOWN",
  "confidence": 0,
  "entities": {
    "order_id": null,
    "product_name": null,
    "skin_type": null
  }
}
"""
        completion = await asyncio.to_thread(
            client.chat.completions.create,
            model=GROQ_MODEL_NAME,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": text},
            ],
            temperature=0.1,
            max_tokens=300,
        )
        content = completion.choices[0].message.content if completion.choices else ""
        content = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", content, flags=re.IGNORECASE)
        data = json.loads(content)
        allowed_intents = {
            "GREETING", "PRODUCT.SEARCH", "PRODUCT.DETAIL", "PRODUCT.RECOMMEND",
            "CLINIC.SERVICE", "ORDER.TRACK", "ORDER.CANCEL", "ORDER.RETURN", "UNKNOWN",
        }
        intent = str(data.get("intent", "UNKNOWN")).strip().upper()
        if intent not in allowed_intents:
            intent = "UNKNOWN"
        entities = data.get("entities", {})
        if not isinstance(entities, dict):
            entities = {}
        try:
            confidence = max(0, min(10, int(data.get("confidence", 0))))
        except (TypeError, ValueError):
            confidence = 0
        return {
            "intent": intent,
            "confidence": confidence,
            "entities": entities,
        }
    except Exception as e:
        print(f"[IntentClassifier LLM Fallback Error]: {e}")
        return {"intent": "UNKNOWN", "confidence": 0, "entities": {}}

class IntentClassifier:
    async def run(self, processed: Any) -> IntentResult:
        if isinstance(processed, dict):
            text = processed.get("message") or processed.get("cleaned_text") or processed.get("raw_message", "")
            lang = processed.get("language", "vi")
        elif hasattr(processed, "message"):
            text = processed.message
            lang = getattr(processed, "language", "vi")
        else:
            text = str(processed)
            lang = "vi"

        print(f"[IntentClassifier] Classifying: '{text}'")
        table = VI_KEYWORDS if lang == "vi" else EN_KEYWORDS

        scores: Dict[str, int] = {}
        for key, phrases in table.items():
            scores[key] = _match_score(text, phrases)

        sorted_scores = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        top_key = sorted_scores[0][0] if sorted_scores and sorted_scores[0][1] > 0 else "UNKNOWN"
        top_score = sorted_scores[0][1] if sorted_scores else 0

        entities = extract_entities(text)

        # A zero keyword score means the utterance needs semantic classification.
        if top_score == 0 or top_key == "UNKNOWN":
            print("[IntentClassifier] Keyword confidence = 0 (UNKNOWN), activating LLM Fallback...")
            llm_result = await _llm_fallback_intent(text)
            top_key = llm_result.get("intent", "UNKNOWN")
            top_score = llm_result.get("confidence", 0)
            llm_entities = llm_result.get("entities", {})
            entities.update(
                {
                    key: value
                    for key, value in llm_entities.items()
                    if value is not None and str(value).strip()
                }
            )
            if top_key == "UNKNOWN":
                top_score = 0
        else:
            top_score = min(10, top_score)

        print(f"[IntentClassifier] Final Intent: {top_key} ({top_score}), Entities: {entities}")

        return IntentResult(
            intent=top_key,
            confidence=top_score,
            entities=entities,
        )

    def classify(self, message: str) -> str:
        # Synchronous wrapper for legacy calls
        table = VI_KEYWORDS
        scores: Dict[str, int] = {}
        for key, phrases in table.items():
            scores[key] = _match_score(message, phrases)
        sorted_scores = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        return sorted_scores[0][0] if sorted_scores and sorted_scores[0][1] > 0 else "UNKNOWN"
