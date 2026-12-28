"""Pydantic schemas for request validation and API responses."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


# --- Document Schemas ---

class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    file_type: str
    file_size: int
    status: str
    error_message: Optional[str] = None
    chunk_count: int
    char_count: int
    created_at: datetime
    updated_at: datetime
    indexed_at: Optional[datetime] = None


class DocumentUploadResponse(BaseModel):
    documents: List[DocumentOut]
    errors: List[Dict[str, str]] = Field(default_factory=list)


class DocumentChunkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    document_id: str
    chunk_index: int
    content: str
    char_count: int
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


# --- Source / Retrieval Schemas ---

class RetrievedSource(BaseModel):
    chunk_id: str
    document_id: str
    document_name: str
    file_type: str
    chunk_index: int
    content: str
    score: float
    metadata: Dict[str, Any] = Field(default_factory=dict)


# --- Conversation & Message Schemas ---

class ConversationCreate(BaseModel):
    title: Optional[str] = "New Conversation"


class ConversationRename(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    role: str
    content: str
    sources: List[RetrievedSource] = Field(default_factory=list)
    model_used: Optional[str] = None
    has_context: bool = True
    created_at: datetime


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class ConversationDetailOut(ConversationOut):
    messages: List[MessageOut] = Field(default_factory=list)


# --- Chat Schemas ---

class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=5, ge=1, le=20)
    similarity_threshold: float = Field(default=0.10, ge=0.0, le=1.0)
    stream: bool = True
    regenerate: bool = False


class ChatResponse(BaseModel):
    conversation_id: str
    conversation_title: str
    user_message: MessageOut
    assistant_message: MessageOut
    sources: List[RetrievedSource]
    has_context: bool


# --- Dashboard & Health Schemas ---

class KnowledgeBaseStatus(BaseModel):
    status: str  # ready | empty | indexing | degraded
    embedding_provider: str
    embedding_dimension: int
    faiss_vector_count: int
    groq_configured: bool
    groq_model: str
    default_top_k: int
    default_similarity_threshold: float


class DashboardStats(BaseModel):
    total_documents: int
    indexed_documents: int
    processing_documents: int
    failed_documents: int
    total_chunks: int
    total_conversations: int
    total_questions: int
    recent_conversations: List[ConversationOut]
    recent_documents: List[DocumentOut]
    knowledge_base: KnowledgeBaseStatus
