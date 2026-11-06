import os
from pathlib import Path
from typing import Optional, Any
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from agents.executor import Executor
from agents.response_generator import ResponseGenerator
from memory.chat_history import chat_memory

load_dotenv(Path(__file__).resolve().with_name(".env"))

app = FastAPI(
    title="AI Multi-Agent Chatbot Service",
    description="FastAPI service implementing 5-Agent pipeline for E-commerce & Clinic",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

input_processor = InputProcessor()
intent_classifier = IntentClassifier()
orchestrator = Orchestrator()
executor = Executor()
response_generator = ResponseGenerator()

class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    sessionId: Optional[str] = None
    message: Optional[str] = None
    text: Optional[str] = None
    customer_id: Optional[Any] = None
    user_id: Optional[Any] = None

    def get_clean_message(self) -> str:
        return (self.message or self.text or "").strip()

    def get_clean_session(self) -> str:
        return self.session_id or self.sessionId or "default_session"

    def get_clean_customer_id(self) -> Optional[str]:
        val = self.customer_id or self.user_id
        return str(val) if val is not None else None

class ChatResponse(BaseModel):
    success: bool
    reply: str
    intent: str
    quick_replies: list

@app.get("/")
def read_root():
    return {"status": "running", "service": "AI Multi-Agent Chatbot Service", "port": 8000}

@app.post("/api/v1/chat", response_model=ChatResponse)
def chat_endpoint(payload: ChatRequest):
    try:
        clean_message = payload.get_clean_message()
        clean_session = payload.get_clean_session()
        clean_customer_id = payload.get_clean_customer_id()

        if not clean_message:
            raise HTTPException(status_code=400, detail="Message cannot be empty")

        processed_input = input_processor.process(
            session_id=clean_session,
            message=clean_message,
            customer_id=clean_customer_id
        )

        chat_memory.add_message(clean_session, "user", clean_message)

        intent = intent_classifier.classify(processed_input["message"])

        plan = orchestrator.orchestrate(intent, processed_input["message"])

        execution_result = executor.execute(plan)

        reply, quick_replies = response_generator.generate(
            intent=intent,
            plan=plan,
            execution_result=execution_result,
            message=clean_message,
            history=processed_input["history"]
        )

        chat_memory.add_message(clean_session, "assistant", reply)

        return {
            "success": True,
            "reply": reply,
            "intent": intent,
            "quick_replies": quick_replies
        }

    except HTTPException as he:
        raise he
    except Exception as e:
        print(f"Error in chat endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
