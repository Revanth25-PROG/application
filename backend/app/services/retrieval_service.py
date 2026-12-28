"""Semantic retrieval service querying FAISS and enriching results with SQLite chunk data."""

from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.entities import Document, DocumentChunk
from app.schemas.schemas import RetrievedSource
from app.services.embedding_service import get_embedding_service
from app.services.vector_store import get_vector_store
from app.utils.helpers import safe_json_loads


def retrieve_relevant_chunks(
    db: Session,
    query: str,
    top_k: int = 5,
    similarity_threshold: float = 0.10,
    document_ids: Optional[List[str]] = None,
) -> List[RetrievedSource]:
    """
    Embed the user query, search FAISS, and hydrate matching chunk records from SQLite.
    """
    cleaned_query = query.strip()
    if not cleaned_query:
        return []

    embedding_service = get_embedding_service()
    vector_store = get_vector_store()

    query_vec = embedding_service.embed_query(cleaned_query)
    hits = vector_store.search(
        query_vector=query_vec,
        top_k=top_k,
        similarity_threshold=similarity_threshold,
        document_ids=document_ids,
    )
    if not hits:
        return []

    chunk_ids = [meta.get("chunk_id") for meta, _ in hits if meta.get("chunk_id")]
    doc_ids = list({meta.get("document_id") for meta, _ in hits if meta.get("document_id")})

    chunks_by_id = {
        c.id: c
        for c in db.query(DocumentChunk).filter(DocumentChunk.id.in_(chunk_ids)).all()
    }
    docs_by_id = {
        d.id: d
        for d in db.query(Document).filter(Document.id.in_(doc_ids)).all()
    }

    sources: List[RetrievedSource] = []
    for meta, score in hits:
        chunk_id = meta.get("chunk_id", "")
        doc_id = meta.get("document_id", "")
        chunk = chunks_by_id.get(chunk_id)
        doc = docs_by_id.get(doc_id)
        if not chunk or not doc or doc.status != "indexed":
            continue

        chunk_meta = safe_json_loads(chunk.metadata_json, default={})
        sources.append(
            RetrievedSource(
                chunk_id=chunk.id,
                document_id=doc.id,
                document_name=doc.filename,
                file_type=doc.file_type,
                chunk_index=chunk.chunk_index,
                content=chunk.content,
                score=round(float(score), 4),
                metadata=chunk_meta if isinstance(chunk_meta, dict) else {},
            )
        )

    return sources
