"""Embedding generation service with Sentence-Transformers and deterministic fallback."""

import logging
from functools import lru_cache
from typing import List

import numpy as np
from sklearn.feature_extraction.text import HashingVectorizer

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """
    Generates L2-normalized dense float32 embeddings for FAISS cosine similarity search.

    Modes:
    - `sentence_transformers`: Uses HuggingFace Sentence-Transformers (e.g. all-MiniLM-L6-v2)
      when installed.
    - `hashing_ngram`: Fast, stateless, zero-download L2-normalized n-gram HashingVectorizer
      that produces fixed-dimension dense float32 vectors suitable for persistent incremental
      indexing across restarts.
    - `auto`: Uses `sentence_transformers` if importable and enabled; otherwise falls back
      to `hashing_ngram`.
    """

    def __init__(self, provider: str = "auto", model_name: str = "all-MiniLM-L6-v2", dimension: int = 384):
        self.model_name = model_name
        self.requested_provider = provider.lower()
        self._st_model = None
        self._hasher = None
        self.active_provider = "hashing_ngram"
        self.dimension = dimension

        if self.requested_provider in ("auto", "sentence_transformers"):
            if self._try_load_sentence_transformers():
                self.active_provider = f"sentence_transformers ({self.model_name})"
                return
            elif self.requested_provider == "sentence_transformers":
                logger.warning(
                    "sentence-transformers requested but unavailable; falling back to hashing_ngram."
                )

        # Deterministic, stateless L2-normalized word+char n-gram vectorizer
        self._hasher = HashingVectorizer(
            n_features=self.dimension,
            alternate_sign=False,
            norm=None,
            ngram_range=(1, 2),
            token_pattern=r"(?u)\b[a-zA-Z_][a-zA-Z0-9_]*\b|\b\d+\b",
            lowercase=True,
        )
        self.active_provider = "hashing_ngram (local-fast)"
        logger.info("Using local hashing_ngram embedding provider (dim=%d).", self.dimension)

    def _try_load_sentence_transformers(self) -> bool:
        try:
            from sentence_transformers import SentenceTransformer

            self._st_model = SentenceTransformer(self.model_name)
            self.dimension = int(self._st_model.get_sentence_embedding_dimension())
            logger.info(
                "Loaded SentenceTransformer model '%s' (dim=%d).",
                self.model_name,
                self.dimension,
            )
            return True
        except Exception as exc:
            logger.info("SentenceTransformer unavailable (%s); using local fallback.", exc)
            self._st_model = None
            return False

    def embed_texts(self, texts: List[str]) -> np.ndarray:
        """Encode a batch of strings into an L2-normalized (N, dim) float32 array."""
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)

        if self._st_model is not None:
            vectors = self._st_model.encode(
                texts,
                normalize_embeddings=True,
                convert_to_numpy=True,
                show_progress_bar=False,
            )
            return np.asarray(vectors, dtype=np.float32)

        sparse_mat = self._hasher.transform(texts)
        dense = sparse_mat.toarray().astype(np.float32)
        # Apply sublinear TF scaling (log(1 + tf)) before L2 normalization
        dense = np.log1p(np.maximum(dense, 0.0))
        norms = np.linalg.norm(dense, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        return dense / norms

    def embed_query(self, query: str) -> np.ndarray:
        """Encode a single query string into shape (1, dim) float32 array."""
        return self.embed_texts([query])


@lru_cache
def get_embedding_service() -> EmbeddingService:
    settings = get_settings()
    return EmbeddingService(
        provider=settings.embedding_provider,
        model_name=settings.embedding_model,
        dimension=settings.embedding_dimension,
    )
