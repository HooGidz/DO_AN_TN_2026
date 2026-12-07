import os
from pathlib import Path
from typing import Optional, Any
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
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

    def get_raw_message(self) -> str:
        if self.message is not None and self.message.strip():
            return self.message
        return self.text or ""

    def get_clean_message(self) -> str:
        return self.get_raw_message().strip()

    def get_clean_session(self) -> str:
        return self.session_id or self.sessionId or "default_session"

    def get_clean_customer_id(self) -> Optional[str]:
        val = self.customer_id if self.customer_id is not None else self.user_id
        if val is None:
            return None
        cleaned = str(val).strip()
        return cleaned or None

class ChatResponse(BaseModel):
    success: bool
    reply: str
    intent: str
    quick_replies: list

@app.get("/")
def read_root():
    return {"status": "running", "service": "AI Multi-Agent Chatbot Service", "port": 8000}

@app.post("/api/v1/chat", response_model=ChatResponse)
async def chat_endpoint(
    payload: ChatRequest,
    authorization: Optional[str] = Header(default=None),
):
    try:
        raw_message = payload.get_raw_message()
        clean_message = raw_message.strip()
        clean_session = payload.get_clean_session()
        clean_customer_id = payload.get_clean_customer_id()
        authenticated_customer_id = clean_customer_id if authorization else None

        if not clean_message:
            raise HTTPException(status_code=400, detail="Message cannot be empty")

        processed_input = input_processor.process(
            session_id=clean_session,
            message=raw_message,
            customer_id=clean_customer_id
        )

        chat_memory.add_message(clean_session, "user", clean_message)

        intent_result = await intent_classifier.run(processed_input)

        plan = orchestrator.orchestrate(
            intent_result.to_dict(),
            processed_input.message,
            customer_id=authenticated_customer_id,
            context=processed_input.context,
        )

        execution_result = await run_in_threadpool(executor.execute, plan, authorization)

        reply, quick_replies = await response_generator.generate(
            intent=intent_result.intent,
            plan=plan,
            execution_result=execution_result,
            message=clean_message,
            history=processed_input.history
        )

        chat_memory.add_message(clean_session, "assistant", reply)

        return {
            "success": True,
            "reply": reply,
            "intent": intent_result.intent,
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
