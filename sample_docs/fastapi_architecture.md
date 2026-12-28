# FastAPI Microservice Architecture Guide

## Overview
Our platform uses FastAPI with a clean layered architecture separating HTTP routes, domain services, persistence models, and configuration.

## Core Layers
1. **Routes (`app/api/routes/`)**: Validate HTTP requests with Pydantic schemas, invoke services, and return typed JSON or Server-Sent Events (SSE).
2. **Services (`app/services/`)**: Contain pure business logic including document extraction, chunking, embedding generation, FAISS vector search, and Groq LLM orchestration.
3. **Database (`app/database/`)**: SQLAlchemy engine configured for SQLite with Write-Ahead Logging (WAL) and foreign key enforcement enabled on every connection.
4. **Configuration (`app/core/config.py`)**: Uses `pydantic-settings` to load typed environment variables from `.env` with safe defaults.

## Authentication & Rate Limiting
- All protected endpoints require a Bearer JWT token issued by `/api/auth/token`.
- Access tokens expire after 30 minutes; refresh tokens are rotated every 7 days.
- Public read endpoints allow 120 requests/minute per IP; write endpoints allow 30 requests/minute per user.

## Error Handling Convention
Return standard FastAPI `HTTPException` payloads:
- `400 Bad Request` — Invalid input or unsupported file type.
- `404 Not Found` — Requested document or conversation ID does not exist.
- `503 Service Unavailable` — Upstream Groq API key missing or temporarily unreachable.
