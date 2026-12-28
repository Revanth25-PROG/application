"""Document upload, listing, search, status, chunks, and deletion endpoints."""

import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.db import get_db
from app.models.entities import Document, DocumentChunk
from app.schemas.schemas import DocumentChunkOut, DocumentOut, DocumentUploadResponse
from app.services.indexing_service import process_and_index_document
from app.services.vector_store import get_vector_store
from app.utils.helpers import safe_json_loads, sanitize_filename

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_documents(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    """Upload one or more supported documents and trigger background RAG indexing."""
    settings = get_settings()
    upload_dir = settings.resolve_path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)

    uploaded_docs: List[Document] = []
    errors = []

    for upload in files:
        raw_name = upload.filename or "untitled"
        safe_name = sanitize_filename(raw_name)
        ext = Path(safe_name).suffix.lower()

        if ext not in settings.allowed_extensions:
            errors.append(
                {
                    "filename": raw_name,
                    "error": (
                        f"Unsupported file type '{ext or 'none'}'. "
                        f"Allowed: {', '.join(settings.allowed_extensions)}"
                    ),
                }
            )
            continue

        content = await upload.read()
        if not content:
            errors.append({"filename": raw_name, "error": "File is empty."})
            continue

        if len(content) > settings.max_upload_size_bytes:
            errors.append(
                {
                    "filename": raw_name,
                    "error": f"File exceeds maximum size of {settings.max_upload_size_mb} MB.",
                }
            )
            continue

        doc_id = str(uuid.uuid4())
        stored_filename = f"{doc_id}_{safe_name}"
        stored_path = upload_dir / stored_filename
        stored_path.write_bytes(content)

        doc = Document(
            id=doc_id,
            filename=safe_name,
            stored_path=str(stored_path),
            file_type=ext.lstrip("."),
            file_size=len(content),
            status="uploaded",
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        background_tasks.add_task(process_and_index_document, doc.id)
        uploaded_docs.append(doc)

    return DocumentUploadResponse(
        documents=[DocumentOut.model_validate(d) for d in uploaded_docs],
        errors=errors,
    )


@router.get("", response_model=List[DocumentOut])
def list_documents(
    search: Optional[str] = Query(default=None, description="Filter by filename"),
    status: Optional[str] = Query(default=None, description="Filter by status"),
    file_type: Optional[str] = Query(default=None, description="Filter by file extension"),
    db: Session = Depends(get_db),
):
    """List uploaded documents with optional search and status filters."""
    query = db.query(Document)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(Document.filename.ilike(pattern))
    if status:
        query = query.filter(Document.status == status.strip().lower())
    if file_type:
        query = query.filter(Document.file_type == file_type.strip().lower().lstrip("."))

    docs = query.order_by(Document.created_at.desc()).all()
    return [DocumentOut.model_validate(d) for d in docs]


@router.get("/{document_id}", response_model=DocumentOut)
def get_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return DocumentOut.model_validate(doc)


@router.get("/{document_id}/chunks", response_model=List[DocumentChunkOut])
def get_document_chunks(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    return [
        DocumentChunkOut(
            id=c.id,
            document_id=c.document_id,
            chunk_index=c.chunk_index,
            content=c.content,
            char_count=c.char_count,
            metadata=safe_json_loads(c.metadata_json, default={}),
            created_at=c.created_at,
        )
        for c in chunks
    ]


@router.post("/{document_id}/reindex", response_model=DocumentOut)
def reindex_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    doc.status = "uploaded"
    doc.error_message = None
    db.commit()
    db.refresh(doc)
    background_tasks.add_task(process_and_index_document, doc.id)
    return DocumentOut.model_validate(doc)


@router.delete("/{document_id}")
def delete_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    # Remove vectors from persistent FAISS store
    vector_store = get_vector_store()
    removed_vectors = vector_store.remove_document(document_id)

    # Remove file on disk if it still exists
    try:
        stored = Path(doc.stored_path)
        if stored.exists():
            stored.unlink()
    except OSError:
        pass

    db.delete(doc)
    db.commit()
    return {
        "deleted": True,
        "document_id": document_id,
        "removed_vectors": removed_vectors,
    }
