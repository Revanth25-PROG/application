"""SQLAlchemy ORM entities for documents, chunks, conversations, and messages."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Document(Base):
    """Represents an uploaded technical document or source file."""

    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=new_id)
    filename = Column(String(255), nullable=False)
    stored_path = Column(String(512), nullable=False)
    file_type = Column(String(20), nullable=False)  # pdf, txt, docx, md, py, js, java
    file_size = Column(Integer, nullable=False, default=0)
    status = Column(
        String(32), nullable=False, default="uploaded"
    )  # uploaded | extracting | chunking | embedding | indexed | failed
    error_message = Column(Text, nullable=True)
    chunk_count = Column(Integer, nullable=False, default=0)
    char_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    indexed_at = Column(DateTime(timezone=True), nullable=True)

    chunks = relationship(
        "DocumentChunk",
        back_populates="document",
        cascade="all, delete-orphan",
    )


class DocumentChunk(Base):
    """Represents a chunk derived from a document and stored in FAISS."""

    __tablename__ = "document_chunks"

    id = Column(String(36), primary_key=True, default=new_id)
    document_id = Column(
        String(36),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    chunk_index = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    char_count = Column(Integer, nullable=False, default=0)
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    document = relationship("Document", back_populates="chunks")


class Conversation(Base):
    """Represents a persistent chat conversation thread."""

    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, default=new_id)
    title = Column(String(255), nullable=False, default="New Conversation")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    messages = relationship(
        "Message",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="Message.created_at",
    )


class Message(Base):
    """Represents a single user or assistant message in a conversation."""

    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, default=new_id)
    conversation_id = Column(
        String(36),
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    sources_json = Column(Text, nullable=True)
    model_used = Column(String(120), nullable=True)
    has_context = Column(Integer, nullable=False, default=1)  # 1 true, 0 false
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    conversation = relationship("Conversation", back_populates="messages")
