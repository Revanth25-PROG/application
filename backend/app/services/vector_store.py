"""Persistent vector store using FAISS with an automatic pure-NumPy fallback."""

import json
import logging
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.core.config import get_settings
from app.services.embedding_service import get_embedding_service

logger = logging.getLogger(__name__)

# Gracefully handle platforms where FAISS native DLLs are unavailable or blocked
# (e.g., Windows Smart App Control / Application Control policies).
try:
    import faiss  # type: ignore

    FAISS_AVAILABLE = True
except (ImportError, OSError) as _exc:
    faiss = None
    FAISS_AVAILABLE = False
    logger.warning(
        "FAISS native library unavailable (%s). Using persistent NumPy cosine vector store fallback.",
        _exc,
    )


class FAISSVectorStore:
    """
    Thread-safe, disk-persisted vector store supporting inner-product cosine similarity.

    Because embeddings are L2-normalized, inner product equals cosine similarity in [-1, 1].
    Uses FAISS IndexIDMap2(IndexFlatIP) when available; otherwise automatically falls back
    to an exact NumPy float32 matrix store persisted as vectors.npy + metadata.json.
    """

    def __init__(self, index_dir: Optional[Path] = None, dimension: Optional[int] = None):
        settings = get_settings()
        self.index_dir = index_dir or settings.resolve_path(settings.faiss_index_dir)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        self.index_path = self.index_dir / "index.faiss"
        self.numpy_path = self.index_dir / "vectors.npy"
        self.ids_path = self.index_dir / "ids.npy"
        self.meta_path = self.index_dir / "metadata.json"

        emb = get_embedding_service()
        self.dimension = dimension or emb.dimension
        self.use_faiss = FAISS_AVAILABLE
        self.backend_name = "faiss" if self.use_faiss else "numpy-cosine"
        self._lock = threading.RLock()

        self._index = None
        self._vectors: np.ndarray = np.zeros((0, self.dimension), dtype=np.float32)
        self._ids: np.ndarray = np.zeros((0,), dtype=np.int64)
        self._next_id: int = 1
        # Maps str(vector_id) -> chunk metadata dict
        self._metadata: Dict[str, Dict[str, Any]] = {}
        self._load()

    def _create_empty_index(self):
        base = faiss.IndexFlatIP(self.dimension)
        return faiss.IndexIDMap2(base)

    def _reset_storage(self) -> None:
        if self.use_faiss:
            self._index = self._create_empty_index()
        else:
            self._vectors = np.zeros((0, self.dimension), dtype=np.float32)
            self._ids = np.zeros((0,), dtype=np.int64)
        self._metadata = {}
        self._next_id = 1

    def _load(self) -> None:
        with self._lock:
            if not self.meta_path.exists():
                self._reset_storage()
                return

            try:
                with self.meta_path.open("r", encoding="utf-8") as fh:
                    data = json.load(fh)
            except Exception as exc:
                logger.error("Failed to read vector metadata (%s); starting fresh.", exc)
                self._reset_storage()
                return

            if self.use_faiss and self.index_path.exists():
                try:
                    loaded_index = faiss.read_index(str(self.index_path))
                    if loaded_index.d != self.dimension:
                        logger.warning(
                            "FAISS index dimension mismatch (%d != %d); resetting index.",
                            loaded_index.d,
                            self.dimension,
                        )
                        self._reset_storage()
                        return
                    self._index = loaded_index
                    self._metadata = data.get("metadata", {})
                    self._next_id = int(data.get("next_id", 1))
                    logger.info(
                        "Loaded persistent FAISS index with %d vectors.",
                        self._index.ntotal,
                    )
                    return
                except Exception as exc:
                    logger.error("Failed to load FAISS index (%s); starting fresh.", exc)
                    self._reset_storage()
                    return

            if not self.use_faiss and self.numpy_path.exists() and self.ids_path.exists():
                try:
                    vecs = np.load(str(self.numpy_path))
                    ids = np.load(str(self.ids_path))
                    if vecs.ndim != 2 or vecs.shape[1] != self.dimension or len(vecs) != len(ids):
                        logger.warning("NumPy vector store shape mismatch; resetting store.")
                        self._reset_storage()
                        return
                    self._vectors = vecs.astype(np.float32)
                    self._ids = ids.astype(np.int64)
                    self._metadata = data.get("metadata", {})
                    self._next_id = int(data.get("next_id", 1))
                    logger.info(
                        "Loaded persistent NumPy vector store with %d vectors.",
                        len(self._ids),
                    )
                    return
                except Exception as exc:
                    logger.error("Failed to load NumPy vector store (%s); starting fresh.", exc)
                    self._reset_storage()
                    return

            self._reset_storage()

    def _save(self) -> None:
        if self.use_faiss:
            faiss.write_index(self._index, str(self.index_path))
        else:
            np.save(str(self.numpy_path), self._vectors)
            np.save(str(self.ids_path), self._ids)

        payload = {
            "backend": self.backend_name,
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
            if self.use_faiss:
                return int(self._index.ntotal)
            return int(len(self._ids))

    def add_chunks(
        self,
        embeddings: np.ndarray,
        chunk_records: List[Dict[str, Any]],
    ) -> int:
        """Add embedded chunk vectors and their metadata to disk storage."""
        if len(chunk_records) == 0:
            return 0
        if embeddings.shape[0] != len(chunk_records):
            raise ValueError("Embeddings count must match chunk_records count.")

        vectors = np.asarray(embeddings, dtype=np.float32)
        with self._lock:
            ids = np.arange(self._next_id, self._next_id + len(chunk_records), dtype=np.int64)
            self._next_id += len(chunk_records)

            if self.use_faiss:
                self._index.add_with_ids(vectors, ids)
            else:
                if len(self._vectors) == 0:
                    self._vectors = vectors
                    self._ids = ids
                else:
                    self._vectors = np.vstack([self._vectors, vectors])
                    self._ids = np.concatenate([self._ids, ids])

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

            id_set = set(to_remove)
            if self.use_faiss:
                id_array = np.array(to_remove, dtype=np.int64)
                self._index.remove_ids(id_array)
            else:
                keep_mask = np.array([int(i) not in id_set for i in self._ids], dtype=bool)
                self._vectors = self._vectors[keep_mask]
                self._ids = self._ids[keep_mask]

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
            total = self.vector_count
            if total == 0:
                return []

            allowed_docs = set(document_ids) if document_ids else None
            search_k = total if allowed_docs else min(top_k, total)
            q_vec = np.asarray(query_vector, dtype=np.float32)
            if q_vec.ndim == 1:
                q_vec = q_vec.reshape(1, -1)

            if self.use_faiss:
                scores, indices = self._index.search(q_vec, search_k)
                score_list = scores[0].tolist()
                id_list = indices[0].tolist()
            else:
                sims = self._vectors @ q_vec[0]
                order = np.argsort(-sims)[:search_k]
                score_list = sims[order].tolist()
                id_list = self._ids[order].tolist()

            results: List[Tuple[Dict[str, Any], float]] = []
            for score, fid in zip(score_list, id_list):
                if fid == -1:
                    continue
                meta = self._metadata.get(str(fid))
                if not meta:
                    continue
                if allowed_docs and meta.get("document_id") not in allowed_docs:
                    continue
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
