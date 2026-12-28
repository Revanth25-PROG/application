"""Language-aware text chunking using LangChain text splitters."""

from typing import Any, Dict, List

from langchain_text_splitters import Language, RecursiveCharacterTextSplitter

from app.core.config import get_settings

_LANGUAGE_MAP = {
    "py": Language.PYTHON,
    "js": Language.JS,
    "java": Language.JAVA,
    "md": Language.MARKDOWN,
}


def split_document_text(
    text: str,
    file_type: str,
    base_metadata: Dict[str, Any] | None = None,
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> List[Dict[str, Any]]:
    """
    Split document text into overlapping chunks with metadata.

    Uses LangChain's language-aware splitters for code and markdown files.
    """
    settings = get_settings()
    size = chunk_size or settings.chunk_size
    overlap = chunk_overlap if chunk_overlap is not None else settings.chunk_overlap
    ext = file_type.lower().lstrip(".")

    language = _LANGUAGE_MAP.get(ext)
    if language is not None:
        splitter = RecursiveCharacterTextSplitter.from_language(
            language=language,
            chunk_size=size,
            chunk_overlap=overlap,
        )
    else:
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=size,
            chunk_overlap=overlap,
            separators=["\n\n", "\n", ". ", " ", ""],
        )

    raw_chunks = splitter.split_text(text)
    chunks: List[Dict[str, Any]] = []
    meta_base = dict(base_metadata or {})

    for idx, content in enumerate(raw_chunks):
        cleaned = content.strip()
        if not cleaned:
            continue
        chunk_meta = {
            **meta_base,
            "chunk_index": idx,
            "file_type": ext,
        }
        chunks.append(
            {
                "chunk_index": idx,
                "content": cleaned,
                "char_count": len(cleaned),
                "metadata": chunk_meta,
            }
        )

    return chunks
