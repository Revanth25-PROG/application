"""Groq LLM service for grounded RAG generation with streaming support."""

import logging
from typing import Dict, Iterator, List, Optional

from groq import Groq

from app.core.config import get_settings
from app.schemas.schemas import RetrievedSource

logger = logging.getLogger(__name__)


class LLMServiceError(Exception):
    """Raised when the Groq LLM cannot be called or fails."""


SYSTEM_PROMPT = """You are DevDocs AI, an expert developer code documentation assistant powered by Retrieval-Augmented Generation (RAG).

Follow these strict grounding rules:
1. Answer using the provided RETRIEVED DOCUMENTATION CONTEXT as your primary source of truth.
2. Cite source documents accurately using inline bracket references like `[filename.ext — Chunk N]` strictly matching the retrieved sources provided below.
3. NEVER fabricate document names, citations, API signatures, or claims that are not present in the retrieved context.
4. If the retrieved context does not contain enough information to answer the question, state clearly: "I could not find sufficient information in the uploaded documentation to fully answer this."
5. Clearly distinguish between:
   - **From your documentation** (facts directly supported by the retrieved context)
   - **General knowledge** (optional brief context only if helpful, explicitly labeled as not from uploaded docs)
6. Format code cleanly using fenced markdown code blocks with the appropriate language tag (e.g., ```python, ```javascript, ```java).
7. Be concise, technically precise, and helpful to software engineers.
"""


def _format_context_block(sources: List[RetrievedSource]) -> str:
    if not sources:
        return "NO RELEVANT DOCUMENTATION CHUNKS WERE RETRIEVED FOR THIS QUERY."

    blocks = []
    for idx, src in enumerate(sources, start=1):
        blocks.append(
            f"[Source {idx}] File: {src.document_name} | Type: {src.file_type.upper()} | "
            f"Chunk: {src.chunk_index} | Similarity: {src.score:.2f}\n"
            f"---\n{src.content}\n---"
        )
    return "\n\n".join(blocks)


def _build_messages(
    query: str,
    sources: List[RetrievedSource],
    history: Optional[List[Dict[str, str]]] = None,
) -> List[Dict[str, str]]:
    messages: List[Dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]

    # Include recent conversation turns for context-aware follow-up questions
    if history:
        for turn in history[-8:]:
            role = turn.get("role", "")
            content = turn.get("content", "")
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content})

    context_text = _format_context_block(sources)
    user_payload = (
        f"RETRIEVED DOCUMENTATION CONTEXT:\n{context_text}\n\n"
        f"DEVELOPER QUESTION:\n{query}\n\n"
        f"Respond accurately based on the retrieved context above. "
        f"Cite sources inline using [filename — Chunk N] only when directly supported."
    )
    messages.append({"role": "user", "content": user_payload})
    return messages


def _get_client() -> Groq:
    settings = get_settings()
    if not settings.groq_configured:
        raise LLMServiceError(
            "GROQ_API_KEY is not configured. Please add your Groq API key to backend/.env "
            "and restart the backend server. Your documents and vector search are still active."
        )
    return Groq(api_key=settings.groq_api_key.strip())


def generate_answer(
    query: str,
    sources: List[RetrievedSource],
    history: Optional[List[Dict[str, str]]] = None,
) -> str:
    """Generate a complete non-streaming answer using Groq."""
    settings = get_settings()
    client = _get_client()
    messages = _build_messages(query, sources, history)

    try:
        completion = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=0.2,
            max_tokens=2048,
        )
        return completion.choices[0].message.content or ""
    except Exception as exc:
        logger.error("Groq API error: %s", exc)
        raise LLMServiceError(f"Groq API request failed: {exc}") from exc


def stream_answer(
    query: str,
    sources: List[RetrievedSource],
    history: Optional[List[Dict[str, str]]] = None,
) -> Iterator[str]:
    """Yield response token chunks from Groq streaming completions."""
    settings = get_settings()
    client = _get_client()
    messages = _build_messages(query, sources, history)

    try:
        stream = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            temperature=0.2,
            max_tokens=2048,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta
            if delta and delta.content:
                yield delta.content
    except Exception as exc:
        logger.error("Groq streaming API error: %s", exc)
        raise LLMServiceError(f"Groq streaming request failed: {exc}") from exc
