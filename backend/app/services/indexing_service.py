"""Background document indexing pipeline: Uploaded -> Extracting -> Chunking -> Embedding -> Indexed."""

import json
import logging
from pathlib import Path

from app.database.db import SessionLocal
from app.models.entities import Document, DocumentChunk, utcnow
from app.services.document_processor import DocumentExtractionError, extract_text_from_file
from app.services.embedding_service import get_embedding_service
from app.services.text_splitter import split_document_text
from app.services.vector_store import get_vector_store

logger = logging.getLogger(__name__)


def _update_status(db, doc: Document, status: str, error_message: str | None = None) -> None:
    doc.status = status
    doc.error_message = error_message
    doc.updated_at = utcnow()
    db.commit()


def process_and_index_document(document_id: str) -> None:
    """
    Execute the complete document ingestion pipeline in its own DB session.

    Only marks status='indexed' after FAISS vector persistence succeeds.
    """
    db = SessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        if not doc:
            logger.warning("Document %s not found for indexing.", document_id)
            return

        file_path = Path(doc.stored_path)

        # Stage 1: Extracting
        _update_status(db, doc, "extracting")
        raw_text, doc_meta = extract_text_from_file(file_path, doc.file_type)
        doc.char_count = len(raw_text)
        db.commit()

        # Stage 2: Chunking
        _update_status(db, doc, "chunking")
        chunks_data = split_document_text(
            text=raw_text,
            file_type=doc.file_type,
            base_metadata={**doc_meta, "document_id": doc.id, "filename": doc.filename},
        )
        if not chunks_data:
            raise DocumentExtractionError("Document yielded zero chunks after text splitting.")

        # Clear any previous chunks/vectors if re-indexing
        db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()
        db.commit()

        chunk_entities = []
        for item in chunks_data:
            entity = DocumentChunk(
                document_id=doc.id,
                chunk_index=item["chunk_index"],
                content=item["content"],
                char_count=item["char_count"],
                metadata_json=json.dumps(item["metadata"], ensure_ascii=False),
            )
            db.add(entity)
            chunk_entities.append(entity)
        db.commit()
        for entity in chunk_entities:
            db.refresh(entity)

        # Stage 3: Embedding
        _update_status(db, doc, "embedding")
        embedding_service = get_embedding_service()
        texts = [c.content for c in chunk_entities]
        vectors = embedding_service.embed_texts(texts)

        # Stage 4: Vector storage (FAISS)
        vector_store = get_vector_store()
        vector_store.remove_document(doc.id)
        records = [
            {
                "chunk_id": c.id,
                "document_id": doc.id,
                "filename": doc.filename,
                "file_type": doc.file_type,
                "chunk_index": c.chunk_index,
            }
            for c in chunk_entities
        ]
        vector_store.add_chunks(vectors, records)

        # Only mark indexed after FAISS save succeeds
        doc.chunk_count = len(chunk_entities)
        doc.status = "indexed"
        doc.error_message = None
        doc.indexed_at = utcnow()
        doc.updated_at = utcnow()
        db.commit()
        logger.info("Successfully indexed '%s' (%d chunks).", doc.filename, doc.chunk_count)

    except Exception as exc:
        logger.exception("Indexing failed for document %s: %s", document_id, exc)
        doc = db.query(Document).filter(Document.id == document_id).first()
        if doc:
            _update_status(db, doc, "failed", error_message=str(exc))
    finally:
        db.close()
