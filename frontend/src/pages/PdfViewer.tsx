import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api } from "../api";
import { cn } from "../components/UI";
import type { Document } from "../types";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const ZOOMS = [1, 1.5, 2, 2.5, 3];

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PdfViewer() {
  const { docId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [docs, setDocs] = useState<Document[]>([]);
  const [doc, setDoc] = useState<Document | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(2);
  const [text, setText] = useState("");
    const [rendering, setRendering] = useState(false);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const pdfRef = useRef<Promise<PDFDocumentProxy> | null>(null);
    const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await api.documents("", "all");
        if (!active) return;
        setDocs(data.documents);
        const found = data.documents.find((item) => item.id === docId) || null;
        setDoc(found);
        if (found) {
          const requested = Number(searchParams.get("page")) || 1;
          setPage(Math.min(Math.max(1, requested), found.pageCount || 1));
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load PDF.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  useEffect(() => {
    if (!docId || !page) return;
    let active = true;
    setText("");
    api
      .pageText(docId, page)
      .then((result) => {
        if (active) setText(result.text);
      })
      .catch((err) => {
        if (active) setText(err instanceof Error ? err.message : "Could not load page text.");
      });
    return () => {
          active = false;
        };
      }, [docId, page]);

      useEffect(() => {
        pdfRef.current = null;
      }, [doc?.id]);

      useEffect(() => {
        if (!doc) return;
            const currentDoc = doc;
            let cancelled = false;
        let task: pdfjsLib.RenderTask | null = null;

        async function renderPage() {
          const canvas = canvasRef.current;
          if (!canvas) return;
          setRendering(true);
          try {
            if (!pdfRef.current) {
              pdfRef.current = fetch(api.downloadUrl(currentDoc.id))
                .then((response) => {
                  if (!response.ok) throw new Error("Could not load the PDF file.");
                  return response.arrayBuffer();
                })
                .then((data) => pdfjsLib.getDocument({ data }).promise);
            }
            const pdf = await pdfRef.current;
            if (cancelled) return;
            const pdfPage = await pdf.getPage(page);
            if (cancelled) return;
            const viewport = pdfPage.getViewport({ scale: zoom });
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            canvas.style.width = `${Math.ceil(viewport.width)}px`;
            canvas.style.height = `${Math.ceil(viewport.height)}px`;
            const context = canvas.getContext("2d");
            if (!context) return;
            task = pdfPage.render({ canvasContext: context, viewport });
            await task.promise;
          } catch (err) {
            if (!cancelled) setError(err instanceof Error ? err.message : "Could not render this page.");
          } finally {
            if (!cancelled) setRendering(false);
          }
        }

        void renderPage();
        return () => {
          cancelled = true;
          if (task) task.cancel();
        };
      }, [doc?.id, doc?.pageCount, page, zoom]);

      function goTo(next: number) {
    if (!doc) return;
    const clamped = Math.min(Math.max(1, next), Math.max(1, doc.pageCount));
    setPage(clamped);
    setSearchParams({ page: String(clamped) }, { replace: true });
  }

  function changeZoom(delta: number) {
    const index = ZOOMS.indexOf(zoom);
    const nextIndex = Math.min(ZOOMS.length - 1, Math.max(0, index + delta));
    setZoom(ZOOMS[nextIndex]);
  }

  if (loading) {
    return (
      <div className="panel h-[70vh] animate-pulse-soft rounded-2xl" />
    );
  }

  if (error || !doc) {
    return (
      <div className="panel flex flex-col items-center justify-center rounded-2xl px-6 py-20 text-center">
        <AlertCircle className="h-10 w-10 text-rose-400" />
        <h1 className="mt-4 text-lg font-bold text-primary">PDF not found</h1>
        <p className="mt-1 max-w-md text-sm text-secondary">
          {error || "This document may have been deleted. Choose another file from the dashboard."}
        </p>
        <Link to="/dashboard" className="btn btn-primary mt-5">
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
      <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/dashboard"
            className="icon-btn h-10 w-10 shrink-0"
            aria-label="Back to dashboard"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-400">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-primary">{doc.filename}</h1>
            <p className="text-xs text-secondary">
              {formatBytes(doc.size)} · {doc.pageCount} pages · page {page} of{" "}
              {Math.max(1, doc.pageCount)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.downloadUrl(doc.id)}
            download={doc.filename}
            className="btn btn-ghost h-9 px-3 text-xs"
          >
            <Download className="h-4 w-4" /> Download
          </a>
          <button
            className="icon-btn h-9 w-9"
            onClick={() => changeZoom(-1)}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-14 text-center text-xs font-semibold text-secondary">
            {zoom}×
          </span>
          <button
            className="icon-btn h-9 w-9"
            onClick={() => changeZoom(1)}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <section className="panel rounded-2xl p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                className="icon-btn h-9 w-9"
                onClick={() => goTo(page - 1)}
                disabled={page <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold text-primary">
                Page {page} / {Math.max(1, doc.pageCount)}
              </span>
              <button
                className="icon-btn h-9 w-9"
                onClick={() => goTo(page + 1)}
                disabled={page >= doc.pageCount}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              {ZOOMS.map((value) => (
                <button
                  key={value}
                  onClick={() => setZoom(value)}
                  className={cn(
                    "rounded-lg px-2 py-1 text-[11px] font-semibold transition",
                    zoom === value
                      ? "bg-violet-500/20 text-violet-300"
                      : "text-secondary hover:bg-black/5"
                  )}
                >
                  {value}×
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-3 max-h-[calc(100vh-18rem)] overflow-auto rounded-xl border border-app bg-black/30 p-4">
                      {rendering && (
                        <div className="absolute left-4 top-4 rounded-lg bg-black/70 px-2 py-1 text-xs text-white">
                          Rendering page…
                        </div>
                      )}
                      <canvas
                        ref={canvasRef}
                        aria-label={`${doc.filename} page ${page}`}
                        className="mx-auto rounded bg-white shadow-2xl"
                      />
                    </div>
        </section>

        <aside className="panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-primary">Page text</h2>
            <span className="rounded-full bg-black/10 px-2 py-1 text-[11px] font-medium text-secondary">
              {page}
            </span>
          </div>
          <div className="mt-3 max-h-[calc(100vh-22rem)] overflow-y-auto rounded-xl border border-app bg-black/5 p-3">
            {text ? (
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-secondary">
                {text}
              </p>
            ) : (
              <div className="space-y-2">
                <div className="h-3 animate-pulse-soft rounded bg-black/10" />
                <div className="h-3 animate-pulse-soft rounded bg-black/10" />
                <div className="h-3 animate-pulse-soft rounded bg-black/10" />
              </div>
            )}
          </div>
          <div className="mt-4 rounded-xl bg-gradient-to-br from-violet-500/10 to-blue-500/10 p-3">
            <p className="text-[11px] leading-relaxed text-secondary">
              Citations from chat open directly on this page. Use the zoom
              controls to inspect the source text closely.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
