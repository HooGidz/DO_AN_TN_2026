import re
from typing import Dict, List, Optional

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

class ProcessedInput:
    def __init__(self, cleaned_text: str, language: str = "vi", **kwargs):
        self.cleaned_text = cleaned_text
        self.language = language
        for k, v in kwargs.items():
            setattr(self, k, v)

class IntentResult:
    def __init__(self, intent: str, confidence: int, secondary_intent: Optional[str] = None):
        self.intent = intent
        self.confidence = confidence
        self.secondary_intent = secondary_intent

    def to_dict(self):
        return {
            "intent": self.intent,
            "confidence": self.confidence,
            "secondary_intent": self.secondary_intent
        }

def _match_score(text: str, phrases: List[str]) -> int:
    score = 0
    text_lower = text.lower()
    for phrase in phrases:
        if phrase in text_lower:
            score += text_lower.count(phrase)
    return score

class IntentClassifier:
    async def run(self, processed: ProcessedInput) -> IntentResult:
        if isinstance(processed, dict):
            text = processed.get("message") or processed.get("cleaned_text") or processed.get("raw_message", "")
            lang = processed.get("language", "vi")
            processed = ProcessedInput(cleaned_text=text, language=lang)
        elif isinstance(processed, str):
            processed = ProcessedInput(cleaned_text=processed, language="vi")

        print(f"[IntentClassifier] Classifying: '{getattr(processed, 'cleaned_text', '')}'")
        text = getattr(processed, 'cleaned_text', '')
        lang = getattr(processed, 'language', 'vi') or "vi"

        # Chọn bảng từ khóa theo ngôn ngữ
        table = VI_KEYWORDS if lang == "vi" else EN_KEYWORDS

        # Tính điểm khớp từ khóa
        scores: Dict[str, int] = {}
        for key, phrases in table.items():
            scores[key] = _match_score(text, phrases)

        # Lấy top các intent có điểm cao nhất
        sorted_scores = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        top_key = sorted_scores[0][0] if sorted_scores and sorted_scores[0][1] > 0 else "UNKNOWN"
        top_score = sorted_scores[0][1] if sorted_scores else 0

        # Phát hiện ý định phụ (Secondary Intent)
        secondary_intent = None
        if len(sorted_scores) > 1 and sorted_scores[1][1] >= 2:
            secondary_intent = sorted_scores[1][0]

        print(f"[IntentClassifier] Top: {top_key} ({top_score}), Secondary: {secondary_intent}")

        return IntentResult(
            intent=top_key,
            confidence=top_score,
            secondary_intent=secondary_intent
        )

    def classify(self, message: str) -> str:
        # Synchronous wrapper for legacy calls
        table = VI_KEYWORDS
        scores: Dict[str, int] = {}
        for key, phrases in table.items():
            scores[key] = _match_score(message, phrases)
        sorted_scores = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        return sorted_scores[0][0] if sorted_scores and sorted_scores[0][1] > 0 else "UNKNOWN"
