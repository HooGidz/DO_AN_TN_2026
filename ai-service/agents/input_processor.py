import re
from typing import Optional
from memory.chat_history import chat_memory

class ProcessedInput:
    def __init__(self, session_id: str, raw_message: str, message: str, language: str, customer_id: Optional[str], history: list):
        self.session_id = session_id
        self.raw_message = raw_message
        self.message = message
        self.language = language
        self.customer_id = customer_id
        self.history = history

    def __getitem__(self, key):
        return getattr(self, key)

    def get(self, key, default=None):
        return getattr(self, key, default)

    def to_dict(self):
        return {
            "session_id": self.session_id,
            "raw_message": self.raw_message,
            "message": self.message,
            "language": self.language,
            "customer_id": self.customer_id,
            "history": self.history
        }

class InputProcessor:
    def process(self, session_id: str, message: str, customer_id: Optional[str] = None) -> ProcessedInput:
        clean_session_id = str(session_id or "default_session").strip() or "default_session"
        raw_msg = str(message or "")

        cleaned = re.sub(r'[\r\n\t]+', ' ', raw_msg)
        cleaned = re.sub(r'[_]+', ' ', cleaned)
        cleaned = re.sub(r'[^\w\s.,!?-]', ' ', cleaned)
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()

        normalized_message = cleaned.lower()

        en_indicators = {
            "hello", "hi", "hey", "i", "you", "my", "your", "want", "need",
            "what", "how", "can", "please", "the", "for", "and", "is", "do",
            "with", "skin", "track", "order", "product", "search", "recommend",
            "price", "shipping", "delivery",
        }
        words = set(normalized_message.split())
        en_match_count = len(words.intersection(en_indicators))

        vi_diacritics = re.search(r'[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]', normalized_message)
        vi_words = {
            "xin", "chào", "giá", "tìm", "đơn", "hàng", "mua", "tôi",
            "mình", "shop", "còn", "không",
        }
        vi_match_count = len(words.intersection(vi_words))

        if en_match_count > vi_match_count and not vi_diacritics:
            language = "en"
        else:
            language = "vi"

        history = [dict(entry) for entry in chat_memory.get_history(clean_session_id)]
        return ProcessedInput(
            session_id=clean_session_id,
            raw_message=raw_msg,
            message=normalized_message,
            language=language,
            customer_id=customer_id,
            history=history
        )
