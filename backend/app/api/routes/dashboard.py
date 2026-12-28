"""Dashboard metrics and knowledge base health endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.db import get_db
from app.models.entities import Conversation, Document, DocumentChunk, Message
from app.schemas.schemas import DashboardStats, DocumentOut, KnowledgeBaseStatus
from app.services.conversation_service import list_conversations
from app.services.embedding_service import get_embedding_service
from app.services.vector_store import get_vector_store

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db)):
    settings = get_settings()
    emb = get_embedding_service()
    vs = get_vector_store()

    total_docs = db.query(func.count(Document.id)).scalar() or 0
    indexed_docs = (
        db.query(func.count(Document.id)).filter(Document.status == "indexed").scalar() or 0
    )
    processing_docs = (
        db.query(func.count(Document.id))
        .filter(Document.status.in_(["uploaded", "extracting", "chunking", "embedding"]))
        .scalar()
        or 0
    )
    failed_docs = (
        db.query(func.count(Document.id)).filter(Document.status == "failed").scalar() or 0
    )
    total_chunks = db.query(func.count(DocumentChunk.id)).scalar() or 0
    total_conversations = db.query(func.count(Conversation.id)).scalar() or 0
    total_questions = (
        db.query(func.count(Message.id)).filter(Message.role == "user").scalar() or 0
    )

    recent_docs = (
        db.query(Document).order_by(Document.created_at.desc()).limit(6).all()
    )
    recent_convs = list_conversations(db, limit=6)

    if processing_docs > 0:
        kb_status = "indexing"
    elif indexed_docs > 0 and vs.vector_count > 0:
        kb_status = "ready"
    elif total_docs > 0 and failed_docs == total_docs:
        kb_status = "degraded"
    else:
        kb_status = "empty"

    return DashboardStats(
        total_documents=int(total_docs),
        indexed_documents=int(indexed_docs),
        processing_documents=int(processing_docs),
        failed_documents=int(failed_docs),
        total_chunks=int(total_chunks),
        total_conversations=int(total_conversations),
        total_questions=int(total_questions),
        recent_conversations=recent_convs,
        recent_documents=[DocumentOut.model_validate(d) for d in recent_docs],
        knowledge_base=KnowledgeBaseStatus(
            status=kb_status,
            embedding_provider=emb.active_provider,
            embedding_dimension=emb.dimension,
            faiss_vector_count=vs.vector_count,
            groq_configured=settings.groq_configured,
            groq_model=settings.groq_model,
            default_top_k=settings.default_top_k,
            default_similarity_threshold=settings.default_similarity_threshold,
        ),
    )
