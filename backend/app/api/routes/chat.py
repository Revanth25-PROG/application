"""RAG chat endpoint supporting both Server-Sent Events (streaming) and JSON responses."""

import json
import logging
from typing import Iterator

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.db import SessionLocal, get_db
from app.models.entities import Conversation
from app.schemas.schemas import ChatRequest, ChatResponse
from app.services.conversation_service import (
    add_message,
    create_conversation,
    get_history_for_prompt,
)
from app.services.llm_service import LLMServiceError, generate_answer, stream_answer
from app.services.retrieval_service import retrieve_relevant_chunks
from app.utils.helpers import derive_conversation_title

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["Chat"])


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("")
def chat(request: ChatRequest, db: Session = Depends(get_db)):
    """
    Execute the complete RAG pipeline:
    1. Load/create persistent conversation
    2. Retrieve relevant document chunks via FAISS cosine similarity
    3. Pass context + conversation history to Groq LLM
    4. Persist messages & sources in SQLite
    5. Stream tokens via SSE (or return JSON if stream=false)
    """
    settings = get_settings()

    # Resolve conversation
    if request.conversation_id:
        conv = db.query(Conversation).filter(Conversation.id == request.conversation_id).first()
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        title = derive_conversation_title(request.query)
        conv = create_conversation(db, title=title)

    # Grab recent conversation history BEFORE adding current question
    history = get_history_for_prompt(db, conv.id, limit=8)

    # Persist user message unless regenerating the previous turn
    if not request.regenerate:
        user_msg = add_message(db, conv.id, role="user", content=request.query)
        if conv.title == "New Conversation":
            conv.title = derive_conversation_title(request.query)
            db.commit()
            db.refresh(conv)
    else:
        user_msg = None

    # Retrieve relevant chunks from FAISS
    sources = retrieve_relevant_chunks(
        db=db,
        query=request.query,
        top_k=request.top_k,
        similarity_threshold=request.similarity_threshold,
        document_ids=request.document_ids,
    )
    has_context = len(sources) > 0

    if not request.stream:
        try:
            answer = generate_answer(request.query, sources, history=history)
        except LLMServiceError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        assistant_msg = add_message(
            db,
            conv.id,
            role="assistant",
            content=answer,
            sources=sources,
            model_used=settings.groq_model,
            has_context=has_context,
        )
        return ChatResponse(
            conversation_id=conv.id,
            conversation_title=conv.title,
            user_message=user_msg or assistant_msg,
            assistant_message=assistant_msg,
            sources=sources,
            has_context=has_context,
        )

    # Streaming SSE response
    conv_id = conv.id
    conv_title = conv.title
    model_used = settings.groq_model
    user_msg_payload = user_msg.model_dump(mode="json") if user_msg else None
    sources_payload = [s.model_dump(mode="json") for s in sources]

    def event_stream() -> Iterator[str]:
        yield _sse_event(
            "meta",
            {
                "conversation_id": conv_id,
                "conversation_title": conv_title,
                "user_message": user_msg_payload,
                "sources": sources_payload,
                "has_context": has_context,
                "model_used": model_used,
            },
        )

        collected: list[str] = []
        try:
            for token in stream_answer(request.query, sources, history=history):
                collected.append(token)
                yield _sse_event("token", {"token": token})
        except LLMServiceError as exc:
            err_text = str(exc)
            yield _sse_event("error", {"error": err_text})
            return
        except Exception as exc:
            logger.exception("Unexpected error during chat streaming: %s", exc)
            yield _sse_event("error", {"error": f"Unexpected error: {exc}"})
            return

        full_answer = "".join(collected).strip()
        if not full_answer:
            full_answer = "I received an empty response from the model. Please try again."

        stream_db = SessionLocal()
        try:
            saved_msg = add_message(
                stream_db,
                conv_id,
                role="assistant",
                content=full_answer,
                sources=sources,
                model_used=model_used,
                has_context=has_context,
            )
            yield _sse_event(
                "done",
                {"assistant_message": saved_msg.model_dump(mode="json")},
            )
        finally:
            stream_db.close()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
