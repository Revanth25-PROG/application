# DevDocs AI — Intelligent Code Documentation Assistant

A production-quality **Retrieval-Augmented Generation (RAG)** web platform built for developers to upload technical documentation and source code, ask questions in natural language, and receive source-grounded answers with transparent citation and chunk inspection.

---

## Architecture

```
application/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entrypoint, CORS, lifespan init
│   │   ├── core/config.py               # Environment settings (pydantic-settings)
│   │   ├── database/db.py               # SQLite engine (WAL + foreign keys)
│   │   ├── models/entities.py           # SQLAlchemy ORM models
│   │   ├── schemas/schemas.py           # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── document_processor.py    # PDF, DOCX, TXT, MD, PY, JS, JAVA extraction
│   │   │   ├── text_splitter.py         # LangChain language-aware chunking
│   │   │   ├── embedding_service.py     # Sentence-Transformers + local hashing_ngram fallback
│   │   │   ├── vector_store.py          # Persistent FAISS IndexIDMap2(IndexFlatIP)
│   │   │   ├── retrieval_service.py     # Query embedding, search & SQLite hydration
│   │   │   ├── llm_service.py           # Groq LLM grounded generation & SSE streaming
│   │   │   ├── indexing_service.py      # Background ingestion stage orchestrator
│   │   │   └── conversation_service.py  # Persistent conversation/message CRUD
│   │   ├── api/routes/
│   │   │   ├── chat.py                  # POST /api/chat (SSE streaming & JSON)
│   │   │   ├── documents.py             # Upload, list, chunks, reindex, delete
│   │   │   ├── history.py               # Conversation history CRUD & clear
│   │   │   └── dashboard.py             # Metrics & knowledge base diagnostics
│   │   └── utils/helpers.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── services/api.js              # XHR upload progress + SSE chat client
│   │   ├── context/ToastContext.jsx
│   │   ├── utils/formatters.js
│   │   └── components/
│   │       ├── Sidebar.jsx              # Logo, nav, persistent chat history
│   │       ├── ChatView.jsx             # Streaming chat, markdown, scope filter
│   │       ├── SourcesPanel.jsx         # Collapsible retrieved sources inspector
│   │       ├── MarkdownRenderer.jsx     # GFM + Prism syntax highlighting + copy
│   │       ├── DashboardView.jsx        # Metrics, quick-start, KB status
│   │       ├── DocumentsView.jsx        # Drag-drop upload, stage stepper, chunks
│   │       ├── SettingsView.jsx         # Top-K, threshold, system diagnostics
│   │       └── ConfirmDialog.jsx
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
└── sample_docs/                         # Ready-to-upload test files (.md, .py, .js, .java)
```

---

## Features

- **Dark Developer UI**: Three-section layout (left navigation + history sidebar, main streaming chat area, collapsible right retrieved-sources panel) with subtle charcoal surfaces and indigo/blue accents.
- **Document Ingestion Pipeline**: Multi-file drag-and-drop upload for `PDF`, `TXT`, `DOCX`, `MD`, `PY`, `JS`, and `JAVA` with real-time stage tracking:
  `Uploaded → Extracting → Chunking → Embedding → Indexed`
- **Persistent Vector Store (FAISS)**: L2-normalized vectors stored in `faiss.IndexIDMap2(IndexFlatIP(dim))` persisted to disk (`backend/data/faiss_index/`).
- **Flexible Embeddings**:
  - Uses `sentence-transformers` (`all-MiniLM-L6-v2`) automatically when installed.
  - Falls back cleanly to a stateless, zero-download L2-normalized `hashing_ngram` encoder with sublinear TF scaling so the app works immediately offline.
- **Source-Grounded Groq Chat**: Server-Sent Events (SSE) streaming with strict grounding prompts, inline citations (`[filename — Chunk N]`), conversation memory, document-specific scoping, regenerate/retry, and copy answer/code actions.
- **Persistent SQLite History**: Create, reopen, rename, clear, and delete conversations stored in `backend/data/devdocs.db`.
- **Configurable Retrieval**: Tune `Top-K` (1–15) and `Similarity Threshold` (0.00–0.95) directly from the Settings view.
- **Graceful Error Handling**: Missing `GROQ_API_KEY` or API failures return clear actionable errors without fabricating fake AI responses.

---

## Quick Start

### 1. Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and add your Groq API key from [console.groq.com/keys](https://console.groq.com/keys):

```env
GROQ_API_KEY=gsk_your_actual_key_here
GROQ_MODEL=llama-3.3-70b-versatile
```

*(Optional)* For neural dense embeddings:
```bash
pip install sentence-transformers
```

Start the FastAPI backend:

```bash
uvicorn app.main:app --reload --port 8000
```

API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend Setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### 3. Try It with Sample Docs

1. Go to **Uploaded Docs** in the left sidebar.
2. Upload the sample files from `sample_docs/` (`fastapi_architecture.md`, `rag_pipeline_guide.md`, `auth_service.py`, `api_client.js`, `OrderProcessor.java`).
3. Wait until each file reaches **Indexed**.
4. Click **New Chat** and ask:
   - *"How does the RAG ingestion pipeline process and index documents?"*
   - *"Explain how password hashing works in auth_service.py."*
   - *"What retry strategy does DevDocsClient use for HTTP 5xx errors?"*
5. Expand chunks in the **Retrieved Sources** right panel to inspect exact text and cosine similarity scores.

---

## Key API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check, Groq status, FAISS vector count |
| `GET` | `/api/dashboard/stats` | Aggregated metrics, recent docs & chats |
| `POST` | `/api/documents/upload` | Upload one or more files & trigger indexing |
| `GET` | `/api/documents` | List/search/filter uploaded documents |
| `GET` | `/api/documents/{id}/chunks` | Inspect generated chunks for a document |
| `POST` | `/api/documents/{id}/reindex` | Re-run indexing pipeline |
| `DELETE` | `/api/documents/{id}` | Delete file, SQLite chunks & FAISS vectors |
| `POST` | `/api/chat` | RAG chat (SSE streaming or JSON) |
| `GET` | `/api/history` | List saved conversations |
| `POST` | `/api/history` | Create new conversation |
| `GET` | `/api/history/{id}` | Load full conversation messages & sources |
| `PATCH` | `/api/history/{id}` | Rename conversation |
| `POST` | `/api/history/{id}/clear` | Clear all messages in a conversation |
| `DELETE` | `/api/history/{id}` | Delete conversation |

---

## Keyboard Shortcuts

- `Enter` — Send message
- `Shift + Enter` — Insert newline
- `Ctrl / ⌘ + K` — New Chat
- `Ctrl / ⌘ + \` — Toggle right Retrieved Sources panel
