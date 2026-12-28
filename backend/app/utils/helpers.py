"""Shared utility helpers for sanitization, formatting, and JSON parsing."""

import json
import re
from pathlib import Path
from typing import Any, Dict, List


def sanitize_filename(filename: str) -> str:
    """Strip directory traversal and unsafe characters from an uploaded filename."""
    name = Path(filename).name
    name = re.sub(r"[^\w.\- ()]", "_", name)
    return name.strip() or "document"


def safe_json_loads(raw: str | None, default: Any = None) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def derive_conversation_title(query: str, max_len: int = 56) -> str:
    """Generate a concise conversation title from the first user question."""
    cleaned = " ".join(query.strip().split())
    if not cleaned:
        return "New Conversation"
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 1].rstrip() + "…"


def serialize_sources(sources: List[Dict[str, Any]]) -> str:
    return json.dumps(sources, ensure_ascii=False)
