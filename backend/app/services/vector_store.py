"""Persistent FAISS vector store with metadata mapping and document filtering."""

import json
import logging
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import faiss
import numpy as np

from app.core.config import get_settings
from app.services.embedding_service import get_embedding_service

logger = logging.getLogger(__name__)


class FAISSVectorStore:
    """
    Thread-safe, disk-persisted FAISS IndexIDMap2(IndexFlatIP) store.

    Because embeddings are L2-normalized, inner product equals cosine similarity in [-1, 1].
    Stores chunk metadata alongside integer FAISS IDs in metadata.json.
    """

    def __init__(self, index_dir: Optional[Path] = None, dimension: Optional[int] = None):
        settings = get_settings()
        self.index_dir = index_dir or settings.resolve_path(settings.faiss_index_dir)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        self.index_path = self.index_dir / "index.faiss"
        self.meta_path = self.index_dir / "metadata.json"

        emb = get_embedding_service()
        self.dimension = dimension or emb.dimension
        self._lock = threading.RLock()

        self._index: faiss.IndexIDMap2 = self._create_empty_index()
        self._next_id: int = 1
        # Maps str(faiss_id) -> chunk metadata dict
        self._metadata: Dict[str, Dict[str, Any]] = {}
        self._load()

    def _create_empty_index(self) -> faiss.IndexIDMap2:
        base = faiss.IndexFlatIP(self.dimension)
        return faiss.IndexIDMap2(base)

    def _load(self) -> None:
        with self._lock:
            if self.index_path.exists() and self.meta_path.exists():
                try:
                    loaded_index = faiss.read_index(str(self.index_path))
                    with self.meta_path.open("r", encoding="utf-8") as fh:
                        data = json.load(fh)
                    if loaded_index.d != self.dimension:
                        logger.warning(
                            "FAISS index dimension mismatch (%d != %d); resetting index.",
                            loaded_index.d,
                            self.dimension,
                        )
                        self._index = self._create_empty_index()
                        self._metadata = {}
                        self._next_id = 1
                        return
                    self._index = loaded_index
                    self._metadata = data.get("metadata", {})
                    self._next_id = int(data.get("next_id", 1))
                    logger.info(
                        "Loaded persistent FAISS index with %d vectors.",
                        self._index.ntotal,
                    )
                except Exception as exc:
                    logger.error("Failed to load FAISS index (%s); starting fresh.", exc)
                    self._index = self._create_empty_index()
                    self._metadata = {}
                    self._next_id = 1
            else:
                self._index = self._create_empty_index()
                self._metadata = {}
                self._next_id = 1

    def _save(self) -> None:
        faiss.write_index(self._index, str(self.index_path))
        payload = {
            "dimension": self.dimension,
            "next_id": self._next_id,
            "metadata": self._metadata,
        }
        tmp_path = self.meta_path.with_suffix(".json.tmp")
        with tmp_path.open("w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False)
        tmp_path.replace(self.meta_path)

    @property
    def vector_count(self) -> int:
        with self._lock:
            return int(self._index.ntotal)

    def add_chunks(
        self,
        embeddings: np.ndarray,
        chunk_records: List[Dict[str, Any]],
    ) -> int:
        """
        Add embedded chunk vectors and their metadata to FAISS and persist immediately.
        """
        if len(chunk_records) == 0:
            return 0
        if embeddings.shape[0] != len(chunk_records):
            raise ValueError("Embeddings count must match chunk_records count.")

        vectors = np.asarray(embeddings, dtype=np.float32)
        with self._lock:
            ids = np.arange(self._next_id, self._next_id + len(chunk_records), dtype=np.int64)
            self._next_id += len(chunk_records)

            self._index.add_with_ids(vectors, ids)
            for fid, rec in zip(ids.tolist(), chunk_records):
                self._metadata[str(fid)] = rec

            self._save()
            return len(chunk_records)

    def remove_document(self, document_id: str) -> int:
        """Remove all vectors belonging to a document and persist."""
        with self._lock:
            to_remove = [
                int(fid)
                for fid, meta in self._metadata.items()
                if meta.get("document_id") == document_id
            ]
            if not to_remove:
                return 0

            id_array = np.array(to_remove, dtype=np.int64)
            self._index.remove_ids(id_array)
            for fid in to_remove:
                self._metadata.pop(str(fid), None)

            self._save()
            return len(to_remove)

    def search(
        self,
        query_vector: np.ndarray,
        top_k: int = 5,
        similarity_threshold: float = 0.0,
        document_ids: Optional[List[str]] = None,
    ) -> List[Tuple[Dict[str, Any], float]]:
        """
        Perform cosine similarity search over stored vectors.

        Returns list of (metadata_dict, similarity_score) ordered descending by score.
        """
        with self._lock:
            total = int(self._index.ntotal)
            if total == 0:
                return []

            allowed_docs = set(document_ids) if document_ids else None
            # Over-fetch when filtering by document_ids so we still return up to top_k
            search_k = total if allowed_docs else min(top_k, total)
            q_vec = np.asarray(query_vector, dtype=np.float32)
            if q_vec.ndim == 1:
                q_vec = q_vec.reshape(1, -1)

            scores, indices = self._index.search(q_vec, search_k)
            results: List[Tuple[Dict[str, Any], float]] = []

            for score, fid in zip(scores[0].tolist(), indices[0].tolist()):
                if fid == -1:
                    continue
                meta = self._metadata.get(str(fid))
                if not meta:
                    continue
                if allowed_docs and meta.get("document_id") not in allowed_docs:
                    continue
                # Clamp tiny float precision artifacts into [0, 1]
                norm_score = float(max(0.0, min(1.0, score)))
                if norm_score < similarity_threshold:
                    continue
                results.append((meta, norm_score))
                if len(results) >= top_k:
                    break

            return results


_vector_store_singleton: Optional[FAISSVectorStore] = None
_singleton_lock = threading.Lock()


def get_vector_store() -> FAISSVectorStore:
    global _vector_store_singleton
    with _singleton_lock:
        if _vector_store_singleton is None:
            _vector_store_singleton = FAISSVectorStore()
        return _vector_store_singleton
