from memory.chat_history import chat_memory

class InputProcessor:
    def process(self, session_id: str, message: str, customer_id: str = None):
        # 1. Normalize text: strip whitespace, lowercase
        clean_session_id = str(session_id or "default_session").strip() or "default_session"
        clean_message = str(message or "").strip()
        normalized_message = clean_message.lower()
        
        # 2. Load conversation history
        history = chat_memory.get_history(clean_session_id)
        
        return {
            "session_id": clean_session_id,
            "raw_message": clean_message,
            "message": normalized_message,
            "customer_id": customer_id,
            "history": history
        }
