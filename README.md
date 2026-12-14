# DocuMind AI — Intelligent PDF Assistant

A full-stack PDF chatbot with a genuine retrieval-augmented generation (RAG)
pipeline: upload PDFs → extract text → chunk → embed → retrieve → answer with
page-level citations.

Dark, SaaS-style UI (React + TypeScript + Tailwind) with a Python/FastAPI
backend, SQLite metadata, and an in-memory vector index. The backend can also
serve the built frontend, so one process runs the whole app.

---

## Quick start (Windows)

### 1. Backend

```powershell
cd documind-ai
.venv\Scripts\activate
pip install -r backend/requirements.txt
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Interactive API docs: <http://127.0.0.1:8000/docs>

### 2. Frontend (development)

```powershell
cd documind-ai/frontend
npm install
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` to port 8000.

### Production-style single server

The FastAPI app serves `frontend/dist` for all non-API routes, so after building:

```powershell
cd documind-ai/frontend
npm run build

cd ../backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Open <http://127.0.0.1:8000> — landing page, dashboard, chat, PDF viewer, and
settings are all served by the same process.

---

## Deployed on Netlify

Live app: <https://documind-ai-795.netlify.app>

The Netlify deploy uses the React build plus a Node serverless function
(`netlify/functions/api.mjs` → `netlify/lib/app.mjs`). PDF text extraction,
chunking, hash embeddings, retrieval and the extractive/LLM answer path run in
the function; document files and metadata live in Netlify Blobs. PDF pages are
rendered in the browser with `pdfjs-dist`, so the function has no native canvas
dependency and page images work on the free runtime.

Required site environment variables:

- `NETLIFY_BLOBS_SITE_ID` — Netlify site ID
- `NETLIFY_BLOBS_TOKEN` — token allowed to access the site's Blobs
- `MAX_UPLOAD_MB` — set to `5` (Netlify's function payload limit)

`netlify/lib/polyfill.mjs` supplies the `Iterator` global that pdf.js expects on
Node 20 function runtimes.

The Python/FastAPI backend remains available for local development; the Netlify
build uses the Node function instead.

### GitHub projects page

A live, auto-updating page is available at
<https://documind-ai-795.netlify.app/github-projects.html>. It lists the public
GitHub repositories from the GitHub API, refreshes every 10 minutes, and needs
no build step or API key.

---

## What is implemented

- **Landing page** — hero, feature cards, how-it-works, responsive dark/light theme.
- **Dashboard** — drag-and-drop / multi-file upload with progress, PDF validation,
  duplicate SHA-256 detection, per-document processing status, search and status
  filters, document list, recent conversations.
- **Chat** — multi-document selection, conversation history, follow-up context,
  markdown rendering, typing indicator, suggested questions, clear/delete chat,
  and clickable source chips that open the PDF page.
- **PDF viewer** — page rendering with PyMuPDF, previous/next navigation, zoom
  presets, page text panel, direct download, and citation deep links
  (`/pdf/:id?page=N`).
- **Settings** — OpenAI-compatible LLM base URL/model/key, connection test,
  dark/light theme, diagnostics, clear all conversations, delete all documents.

### Processing pipeline

1. Receive and validate PDF(s) (type, 20 MB limit, duplicate hash).
2. Extract text per page with PyMuPDF (line-wrapping normalized).
3. Chunk per page (~900 chars, 150 overlap, sentence/newline aware).
4. Embed chunks (default: deterministic hash embeddings, no downloads).
5. Store chunks, page numbers, and float32 embeddings in SQLite; build a numpy
   matrix for top-k cosine/dot search.
6. On chat: embed the question → retrieve top 6 chunks from selected documents →
   send grounded context to the LLM → save answer + sources.

### LLM

- Default: `https://api.openai.com/v1` + `gpt-4o-mini` (configurable).
- Any OpenAI-compatible `/chat/completions` endpoint works (vLLM, LM Studio,
  Ollama's `/v1` surface, etc.).
- If no API key is configured, or the provider is unreachable, the app falls back
  to an **extractive demo mode**: it returns the most relevant sentences with
  filename/page citations. This is real retrieval over your document, not a
  canned demo answer.
- If the answer is not present, the assistant says:
  “I couldn't find this information in your uploaded documents.”

### Embeddings / vector store

The spec allowed a “lightweight custom RAG pipeline”. For zero model downloads,
the default embedding backend is a hashed bag-of-words/bigram vectorizer
(512 dimensions). For stronger semantic retrieval, install
`sentence-transformers` and set:

```powershell
set EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
```

The code also supports that model automatically when configured. FAISS was not
installed (Windows/wheel availability), so the index is a NumPy matrix with the
same add/search behavior; swapping in `faiss-cpu` is a localized change in
`backend/app/vector_store.py`.

---

## Project structure

```
documind-ai/
  backend/
    app/
      main.py            FastAPI app, SPA/static serving, lifespan rebuild
      routers/api.py     upload, documents, chat, conversations, settings, PDF pages
      models.py          SQLAlchemy models (Document, Chunk, Conversation, Message)
      database.py        SQLite engine/session
      services.py        processing pipeline, chunking, background worker
      pdf_tools.py       PyMuPDF extraction/rendering
      embeddings.py      hash embedder + optional sentence-transformers
      vector_store.py    in-memory numpy top-k retrieval
      llm.py             OpenAI-compatible client + extractive fallback
      settings_store.py  JSON-backed settings (base URL, model, key, theme)
    requirements.txt
  netlify/
    functions/api.mjs     Netlify serverless entrypoint
    lib/                  Node API, Blobs store, PDF text extraction, RAG
    local-server.mjs      optional local runner for the Node API
  frontend/
    src/
      pages/             Landing, Dashboard, Chat, PdfViewer, Settings
      components/        Layout, UI primitives
      api.ts             typed API client + upload progress (XHR)
      types.ts
  data/                  runtime: SQLite DB, uploads, page-render cache, settings.json
  samples/sample.pdf     sample document for quick testing
```

---

## API (subset)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/documents/upload` | multipart field `files` (one or many PDFs) |
| GET | `/api/documents?q=&status=` | list documents |
| DELETE | `/api/documents/{id}` | delete document + chunks + file |
| GET | `/api/documents/{id}/page/{n}/image?zoom=` | rendered page PNG |
| GET | `/api/documents/{id}/page/{n}/text` | page text |
| POST | `/api/chat` | `{message, conversation_id?, document_ids?}` |
| GET | `/api/conversations` | list conversations |
| GET | `/api/conversations/{id}` | messages with sources/mode |
| DELETE | `/api/conversations/{id}/messages` | clear chat history |
| GET/PUT | `/api/settings` | read/update LLM + theme |
| POST | `/api/settings/test` | test LLM connectivity |
| GET | `/api/health` | counts, embedding backend, LLM status |

---

## Testing notes

`samples/sample.pdf` is a 4-page sample with pricing, HR handbook, datasheet,
and FAQ content. Upload it from the dashboard and ask e.g.:

- “What is the Pro plan price?” → answer with `sample.pdf, p. 1`
- “What is the price of cashews?” → “I couldn't find this information…”

Backend was verified end-to-end: upload → processing → retrieval → chat
(fallback and LLM modes), duplicate rejection, page images/text, conversation
persistence, and settings/test.

---

## Limitations / notes

- No user authentication in this build; it is intended for local/trusted use.
- SQLite + in-memory index: restart rebuilds the index from SQLite embeddings.
  For very large corpora, move to Postgres + FAISS/pgvector.
- The default hash embedding backend is fast and dependency-free but lexical;
  use sentence-transformers for semantic embeddings.
- Scanned/image-only PDFs have no extractable text and will report a clear
  error (OCR is a documented roadmap item).
- API keys are stored in `backend/data/settings.json` in plaintext and are
  masked in the UI. Use a local machine or a trusted deployment; add secret
  management before multi-user production.
