"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    """Typed settings loaded from environment / .env file."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "DevDocs AI"
    app_env: str = "development"
    debug: bool = True

    # Groq LLM Configuration
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Storage paths
    data_dir: str = str(BACKEND_ROOT / "data")
    upload_dir: str = str(BACKEND_ROOT / "data" / "uploads")
    faiss_index_dir: str = str(BACKEND_ROOT / "data" / "faiss_index")
    database_url: str = f"sqlite:///{BACKEND_ROOT / 'data' / 'devdocs.db'}"

    # RAG Configuration
    embedding_provider: str = "auto"  # "auto" | "sentence_transformers" | "tfidf_svd"
    embedding_model: str = "all-MiniLM-L6-v2"
    embedding_dimension: int = 384
    chunk_size: int = 1000
    chunk_overlap: int = 200
    default_top_k: int = 5
    default_similarity_threshold: float = 0.10
    max_upload_size_mb: int = 20

    # Supported file extensions
    allowed_extensions: List[str] = [
        ".pdf",
        ".txt",
        ".docx",
        ".md",
        ".py",
        ".js",
        ".java",
    ]

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    def resolve_path(self, raw_path: str) -> Path:
        p = Path(raw_path)
        return p if p.is_absolute() else (BACKEND_ROOT / p).resolve()

    def ensure_directories(self) -> None:
        self.resolve_path(self.data_dir).mkdir(parents=True, exist_ok=True)
        self.resolve_path(self.upload_dir).mkdir(parents=True, exist_ok=True)
        self.resolve_path(self.faiss_index_dir).mkdir(parents=True, exist_ok=True)

    @property
    def resolved_database_url(self) -> str:
        if self.database_url.startswith("sqlite:///./"):
            rel = self.database_url.replace("sqlite:///./", "")
            abs_db = (BACKEND_ROOT / rel).resolve()
            abs_db.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{abs_db}"
        return self.database_url

    @property
    def groq_configured(self) -> bool:
        key = (self.groq_api_key or "").strip()
        return bool(key) and key != "your_groq_api_key_here"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
