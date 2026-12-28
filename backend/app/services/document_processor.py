"""Document text extraction supporting PDF, DOCX, TXT, MD, PY, JS, and JAVA."""

from pathlib import Path
from typing import Any, Dict, Tuple


class DocumentExtractionError(Exception):
    """Raised when a document cannot be read or contains no extractable text."""


def extract_text_from_file(file_path: Path, file_type: str) -> Tuple[str, Dict[str, Any]]:
    """
    Extract raw text and metadata from the given file.

    Returns:
        (extracted_text, metadata_dict)
    """
    ext = file_type.lower().lstrip(".")
    if not file_path.exists():
        raise DocumentExtractionError(f"File not found: {file_path.name}")

    metadata: Dict[str, Any] = {
        "file_type": ext,
        "source": file_path.name,
    }

    if ext == "pdf":
        text, pdf_meta = _extract_pdf(file_path)
        metadata.update(pdf_meta)
    elif ext == "docx":
        text, docx_meta = _extract_docx(file_path)
        metadata.update(docx_meta)
    elif ext in {"txt", "md", "py", "js", "java"}:
        text, text_meta = _extract_plain_text(file_path, ext)
        metadata.update(text_meta)
    else:
        raise DocumentExtractionError(f"Unsupported file type: .{ext}")

    cleaned = text.replace("\x00", "").strip()
    if not cleaned:
        raise DocumentExtractionError(
            "No extractable text was found in this document. "
            "Scanned image-only PDFs require OCR before indexing."
        )

    metadata["char_count"] = len(cleaned)
    metadata["line_count"] = cleaned.count("\n") + 1
    return cleaned, metadata


def _extract_pdf(file_path: Path) -> Tuple[str, Dict[str, Any]]:
    try:
        from pypdf import PdfReader

        reader = PdfReader(str(file_path))
        pages = []
        for idx, page in enumerate(reader.pages, start=1):
            page_text = page.extract_text() or ""
            if page_text.strip():
                pages.append(f"[Page {idx}]\n{page_text.strip()}")
        return "\n\n".join(pages), {"page_count": len(reader.pages)}
    except Exception as exc:
        raise DocumentExtractionError(f"Failed to parse PDF: {exc}") from exc


def _extract_docx(file_path: Path) -> Tuple[str, Dict[str, Any]]:
    try:
        from docx import Document as DocxDocument

        doc = DocxDocument(str(file_path))
        blocks = []
        for para in doc.paragraphs:
            if para.text.strip():
                blocks.append(para.text.strip())
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    blocks.append(" | ".join(cells))
        return "\n\n".join(blocks), {"paragraph_count": len(doc.paragraphs)}
    except Exception as exc:
        raise DocumentExtractionError(f"Failed to parse DOCX: {exc}") from exc


def _extract_plain_text(file_path: Path, ext: str) -> Tuple[str, Dict[str, Any]]:
    raw = file_path.read_bytes()
    for encoding in ("utf-8", "utf-8-sig", "latin-1", "cp1252"):
        try:
            text = raw.decode(encoding)
            return text, {"encoding": encoding, "is_code": ext in {"py", "js", "java"}}
        except UnicodeDecodeError:
            continue
    raise DocumentExtractionError("Could not decode text file with supported encodings.")
