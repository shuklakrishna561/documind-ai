import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Database,
  FileText,
  FileUp,
  Filter,
  Loader2,
  MessageCircle,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api, uploadDocuments } from "../api";
import {
  EmptyState,
  Notice,
  ProgressBar,
  Spinner,
  StatusBadge,
  cn,
} from "../components/UI";
import type { Conversation, Document } from "../types";

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return value;
  }
}

export default function Dashboard() {
  const [docs, setDocs] = useState<Document[]>([]);
  const [convos, setConvs] = useState<Conversation[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [notice, setNotice] = useState<
    { type: "info" | "success" | "error"; text: string } | null
  >(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const [docData, convoData] = await Promise.all([
        api.documents("", "all"),
        api.conversations(),
      ]);
      setDocs(docData.documents);
      setConvs(convoData.conversations);
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to load workspace.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!docs.some((doc) => doc.status === "processing")) return;
    const timer = setTimeout(() => void load(), 1800);
    return () => clearTimeout(timer);
  }, [docs, load]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return docs.filter((doc) => {
      const matchesQuery = !query || doc.filename.toLowerCase().includes(query);
      const matchesStatus =
        status === "all" || (status === "ready" ? doc.status === "ready" : doc.status === status);
      return matchesQuery && matchesStatus;
    });
  }, [docs, q, status]);

  const stats = useMemo(() => {
    const ready = docs.filter((doc) => doc.status === "ready");
    return {
      total: docs.length,
      ready: ready.length,
      pages: ready.reduce((sum, doc) => sum + doc.pageCount, 0),
      chunks: ready.reduce((sum, doc) => sum + doc.chunkCount, 0),
    };
  }, [docs]);

  async function handleFiles(fileList: FileList | null) {
    const picked = Array.from(fileList || []);
    const pdfs = picked.filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    );
    if (!pdfs.length) {
      setNotice({ type: "error", text: "Please choose PDF files to upload." });
      return;
    }
    const oversized = pdfs.some((file) => file.size > 20 * 1024 * 1024);
    if (oversized) {
      setNotice({ type: "error", text: "One or more files exceed the 20 MB limit." });
      return;
    }

    setBusy(true);
    setProgress({ loaded: 0, total: pdfs.reduce((sum, file) => sum + file.size, 0) });
    try {
      const result = await uploadDocuments(pdfs, (loaded, total) => {
        setProgress({ loaded, total });
      });
      const duplicateCount = result.duplicates.length;
      setNotice({
        type: "success",
        text: `Uploaded ${result.documents.length} file(s)${
          duplicateCount ? ` · ${duplicateCount} duplicate(s) skipped` : ""
        }.`,
      });
      await load();
      if (result.documents[0]?.status === "ready") {
        // Let the user pick up the first newly uploaded document.
      }
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Upload failed.",
      });
    } finally {
      setBusy(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function deleteDoc(doc: Document) {
    if (!window.confirm(`Delete "${doc.filename}" and its indexed content?`)) return;
    try {
      await api.deleteDocument(doc.id);
      setNotice({ type: "success", text: `Deleted ${doc.filename}.` });
      await load();
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Delete failed.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
            Workspace
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-secondary">
            Upload PDFs, watch indexing, and start asking questions with citations.
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? <Spinner /> : <FileUp className="h-4 w-4" />}
          Upload PDF
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(event) => void handleFiles(event.target.files)}
        />
      </header>

      {notice && (
        <Notice tone={notice.type}>
          <span className="flex items-start justify-between gap-3">
            <span>{notice.text}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss">
              <X className="h-4 w-4 shrink-0" />
            </button>
          </span>
        </Notice>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total documents", value: stats.total, icon: FileText, caption: "Uploaded and indexed" },
          { label: "Ready to chat", value: stats.ready, icon: Database, caption: "Processed and searchable" },
          { label: "Pages indexed", value: stats.pages, icon: FileText, caption: "Across ready documents" },
          { label: "Chunks", value: stats.chunks, icon: MessageCircle, caption: "Retrieval-ready passages" },
        ].map((stat) => (
          <div key={stat.label} className="panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-secondary">
                {stat.label}
              </p>
              <stat.icon className="h-4 w-4 text-violet-400" />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-primary">{stat.value}</p>
            <p className="mt-1 text-xs text-secondary">{stat.caption}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="min-w-0 space-y-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void handleFiles(event.dataTransfer.files);
            }}
            className={cn(
              "panel flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
              dragging
                ? "border-violet-500 bg-violet-500/10"
                : "border-app bg-panel/50"
            )}
          >
            <div
              className={cn(
                "grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 text-violet-400",
                dragging && "scale-105"
              )}
            >
              {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
            </div>
            <h2 className="mt-4 text-lg font-bold text-primary">
              {dragging ? "Drop your PDFs here" : "Drag and drop PDFs"}
            </h2>
            <p className="mt-1 max-w-md text-sm text-secondary">
              Multiple files are supported. Each PDF is validated, processed in
              the background, and indexed for RAG search.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                className="btn btn-primary"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
              >
                {busy ? <Spinner /> : <FileUp className="h-4 w-4" />}
                Choose PDFs
              </button>
              <span className="text-xs text-secondary">or click the upload button</span>
            </div>
            {progress && progress.total > 0 && (
              <div className="mt-5 w-full max-w-md">
                <div className="mb-1 flex items-center justify-between text-xs text-secondary">
                  <span>Uploading…</span>
                  <span>{Math.round((progress.loaded / progress.total) * 100)}%</span>
                </div>
                <ProgressBar value={(progress.loaded / progress.total) * 100} />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-primary">Documents</h2>
              <p className="text-xs text-secondary">
                {filtered.length} of {docs.length} file(s)
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                <input
                  className="input w-full pl-9 sm:w-56"
                  placeholder="Search documents…"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                />
              </div>
              <div className="relative">
                <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
                <select
                  className="input w-full appearance-none pl-9 pr-8 sm:w-40"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="all">All</option>
                  <option value="ready">Ready</option>
                  <option value="processing">Processing</option>
                  <option value="error">Failed</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="panel h-28 animate-pulse-soft rounded-2xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-7 w-7" />}
              title={docs.length === 0 ? "No documents yet" : "No matching documents"}
              description={
                docs.length === 0
                  ? "Upload a PDF to get started. DocuMind AI will extract, chunk, and index it."
                  : "Try a different search term or status filter."
              }
            >
              {docs.length === 0 && (
                <button className="btn btn-primary" onClick={() => inputRef.current?.click()}>
                  <FileUp className="h-4 w-4" /> Upload your first PDF
                </button>
              )}
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {filtered.map((doc) => (
                <article
                  key={doc.id}
                  className="panel rounded-2xl p-4 transition hover:border-[color-mix(in_srgb,var(--accent)_35%,transparent)]"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-400">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-primary">
                          {doc.filename}
                        </span>
                        <StatusBadge
                          status={doc.status}
                          progress={doc.progress}
                          error={doc.error}
                        />
                      </div>
                      <p className="mt-1 text-xs text-secondary">
                        {formatBytes(doc.size)} · {doc.pageCount} pages ·{" "}
                        {doc.chunkCount} chunks · added {formatDate(doc.createdAt)}
                      </p>
                      {doc.status === "processing" && (
                        <div className="mt-2 max-w-md">
                          <ProgressBar value={doc.progress} />
                          <p className="mt-1 text-[11px] capitalize text-secondary">
                            {doc.stage}
                          </p>
                        </div>
                      )}
                      {doc.status === "error" && (
                        <p className="mt-1 text-xs text-rose-400">{doc.error}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/chat?docs=${doc.id}`}
                        className="btn btn-soft h-9 px-3 text-xs"
                      >
                        <MessageCircle className="h-4 w-4" /> Chat
                      </Link>
                      <Link
                        to={`/pdf/${doc.id}`}
                        className="btn btn-ghost h-9 px-3 text-xs"
                      >
                        View
                      </Link>
                      <button
                        className="icon-btn h-9 w-9"
                        onClick={() => void deleteDoc(doc)}
                        aria-label={`Delete ${doc.filename}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-primary">Recent chats</h2>
              <Link to="/chat" className="text-xs font-semibold text-violet-400 hover:underline">
                Open
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {convos.length === 0 && (
                <p className="rounded-xl border border-app bg-black/5 p-3 text-xs text-secondary">
                  No conversations yet. Ask your first question from any document.
                </p>
              )}
              {convos.slice(0, 5).map((convo) => (
                <Link
                  key={convo.id}
                  to={`/chat?c=${convo.id}`}
                  className="block rounded-xl border border-app bg-black/5 p-3 transition hover:border-[color-mix(in_srgb,var(--accent)_35%,transparent)]"
                >
                  <div className="truncate text-sm font-semibold text-primary">
                    {convo.title}
                  </div>
                  <div className="mt-1 text-[11px] text-secondary">
                    {convo.messageCount} messages · {convo.documentIds.length} doc(s)
                  </div>
                  {convo.lastMessage && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-secondary">
                      {convo.lastMessage}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-violet-500/10 to-blue-500/10 p-5">
            <h3 className="text-sm font-bold text-primary">Good to know</h3>
            <ul className="mt-2 space-y-2 text-xs leading-relaxed text-secondary">
              <li>· 20 MB max per PDF; larger files are rejected.</li>
              <li>· Duplicate hashes are skipped automatically.</li>
              <li>· Processing updates progress in real time.</li>
              <li>· Citations open the exact page in the PDF viewer.</li>
            </ul>
          </div>

          <div className="panel rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-bold text-primary">LLM status</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-secondary">
              Without an API key, DocuMind answers with the most relevant
              passages from your documents (extractive demo mode).
            </p>
            <Link
              to="/settings"
              className="mt-3 inline-flex text-xs font-semibold text-violet-400 hover:underline"
            >
              Configure AI
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
