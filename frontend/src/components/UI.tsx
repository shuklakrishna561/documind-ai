import {
  AlertCircle,
  CheckCircle2,
  FileWarning,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Source } from "../types";

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} />;
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-violet-600 to-blue-600 shadow-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
          <path d="M14 3v6h6" />
          <path d="M8 13h8M8 17h5" strokeLinecap="round" />
        </svg>
      </div>
      <div>
        <div className="text-base font-extrabold tracking-tight text-primary">
          DocuMind <span className="text-secondary">AI</span>
        </div>
        <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-secondary">
          Intelligent PDF Assistant
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({
  status,
  progress,
  error,
}: {
  status: string;
  progress?: number;
  error?: string | null;
}) {
  if (status === "ready") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Ready
      </span>
    );
  }
  if (status === "error") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400"
        title={error || "Processing failed"}
      >
        <FileWarning className="h-3.5 w-3.5" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-400">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      Processing {progress ?? 0}%
    </span>
  );
}

export function ModeBadge({ mode }: { mode: string }) {
  if (mode === "llm") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-400">
        <Sparkles className="h-3.5 w-3.5" />
        LLM answer
      </span>
    );
  }
  if (mode === "fallback") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-400">
        <AlertCircle className="h-3.5 w-3.5" />
        Extractive demo mode
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/10 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
      No answer found
    </span>
  );
}

export function SourceList({
  sources,
  onOpen,
}: {
  sources: Source[];
  onOpen: (source: Source) => void;
}) {
  if (!sources || sources.length === 0) return null;
  return (
    <div className="mt-4 space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-secondary">
        Sources
      </div>
      <div className="space-y-2">
        {sources.map((source) => (
          <button
            key={`${source.chunkId}-${source.page}`}
            type="button"
            onClick={() => onOpen(source)}
            className="block w-full rounded-xl border border-app bg-black/[0.03] p-3 text-left transition hover:border-[color-mix(in_srgb,var(--accent)_45%,transparent)] hover:bg-black/[0.06]"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
              <FileWarning className="h-3.5 w-3.5 text-secondary" />
              <span>{source.filename}</span>
              <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-secondary">
                p. {source.page}
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-secondary">
              {source.excerpt}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
      <div
        className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-500"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="panel flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 text-violet-400">
        {icon}
      </div>
      <h3 className="mt-4 text-lg font-bold text-primary">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-secondary">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function Notice({
  children,
  tone = "error",
}: {
  children: ReactNode;
  tone?: "error" | "info" | "success";
}) {
  const tones = {
    error: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-300",
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  };
  return (
    <div className={cn("flex items-start gap-2 rounded-xl border px-4 py-3 text-sm", tones[tone])}>
      {tone === "error" && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
      {tone === "success" && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}
