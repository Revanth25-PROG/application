# RAG Pipeline Implementation Notes

## Ingestion Workflow
Every uploaded document passes through five tracked stages:
`Uploaded -> Extracting -> Chunking -> Embedding -> Indexed`

A document is only marked `indexed` after its embeddings have been successfully written to the persistent FAISS index on disk (`index.faiss` and `metadata.json`).

## Chunking Strategy
We use LangChain's `RecursiveCharacterTextSplitter` with language-aware separators for Python, JavaScript, Java, and Markdown:
- Default chunk size: **1000 characters**
- Default chunk overlap: **200 characters**
- Preserves class/function boundaries whenever possible.

## Vector Storage & Similarity Search
- Index type: `faiss.IndexIDMap2(faiss.IndexFlatIP(dimension))`
- All vectors are L2-normalized float32 arrays, so inner product equals **cosine similarity** in `[0.0, 1.0]`.
- Users can configure `top_k` (1–20) and `similarity_threshold` (0.0–1.0) per query.
- Optional document scoping allows filtering retrieval to specific document IDs.

## Grounding Policy
- Always cite source files using `[filename — Chunk N]`.
- Never fabricate citations or API signatures.
- If no chunk passes the similarity threshold, inform the user that documentation context was insufficient and separate any general knowledge clearly.
