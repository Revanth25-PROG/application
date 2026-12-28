"""FastAPI application entrypoint for DevDocs AI."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import chat, dashboard, documents, history
from app.core.config import get_settings
from app.database.db import init_db
from app.services.embedding_service import get_embedding_service
from app.services.vector_store import get_vector_store

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.ensure_directories()
    init_db()
    emb = get_embedding_service()
    vs = get_vector_store()
    logger.info(
        "%s started | embeddings=%s (dim=%d) | faiss_vectors=%d | groq_configured=%s",
        settings.app_name,
        emb.active_provider,
        emb.dimension,
        vs.vector_count,
        settings.groq_configured,
    )
    yield


settings = get_settings()

app = FastAPI(
    title="DevDocs AI API",
    description="RAG-based intelligent code documentation assistant powered by FastAPI, FAISS, and Groq.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(history.router)


@app.get("/api/health", tags=["System"])
def health_check():
    emb = get_embedding_service()
    vs = get_vector_store()
    return {
        "status": "ok",
        "app": settings.app_name,
        "groq_configured": settings.groq_configured,
        "groq_model": settings.groq_model,
        "embedding_provider": emb.active_provider,
        "faiss_vector_count": vs.vector_count,
    }
