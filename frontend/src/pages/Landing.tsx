import {
  ArrowRight,
  Check,
  Database,
  FileText,
  FileUp,
  Link2,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Logo, cn } from "../components/UI";

const features = [
  {
    icon: FileText,
    title: "Page-aware PDF extraction",
    text: "Text is extracted with PyMuPDF and keeps page numbers attached, so every answer can point to the exact page.",
  },
  {
    icon: Search,
    title: "Semantic retrieval",
    text: "Documents are chunked and embedded, then a vector search retrieves the passages most relevant to your question.",
  },
  {
    icon: Sparkles,
    title: "Grounded answers",
    text: "The LLM sees only your retrieved context and is instructed to answer from it — never from invented facts.",
  },
  {
    icon: Link2,
    title: "Citations with page numbers",
    text: "Answers include document names and page references. Click a source to open that page in the built-in PDF viewer.",
  },
  {
    icon: Database,
    title: "Multi-document chat",
    text: "Compare and combine several PDFs in one conversation. The search spans every selected document.",
  },
  {
    icon: ShieldCheck,
    title: "Private-by-default setup",
    text: "Metadata and chat history stay in local SQLite. You bring the LLM endpoint and key you want to use.",
  },
];

const steps = [
  {
    n: "01",
    title: "Upload your PDFs",
    text: "Drag one or more PDFs into the dashboard. Files are validated by type and size, and duplicates are detected.",
  },
  {
    n: "02",
    title: "Extract and index",
    text: "The pipeline extracts text, chunks it by page, generates embeddings, and stores the vectors for fast search.",
  },
  {
    n: "03",
    title: "Ask naturally",
    text: "Ask questions or follow up like a normal chat. The retriever finds the most relevant passages first.",
  },
  {
    n: "04",
    title: "Read with citations",
    text: "Every answer is paired with sources. Open a source to inspect the exact page and highlight the context.",
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-40 border-b border-app bg-app/80 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-secondary md:flex">
            <a href="#features" className="transition hover:text-primary">
              Features
            </a>
            <a href="#how" className="transition hover:text-primary">
              How it works
            </a>
            <a href="#start" className="transition hover:text-primary">
              Get started
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/dashboard" className="btn btn-primary hidden sm:inline-flex">
              Open dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.16),transparent_55%)]" />
          <div className="pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
          <div className="pointer-events-none absolute right-0 top-10 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-28 lg:pt-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-app bg-panel px-3 py-1.5 text-xs font-semibold text-secondary">
                <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                RAG-powered PDF intelligence
              </span>

              <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-primary sm:text-5xl lg:text-6xl">
                Your Documents.
                <br />
                <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent">
                  Your AI Assistant.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-secondary sm:text-lg">
                Upload PDFs and ask questions in natural language. DocuMind AI
                extracts the text, finds the relevant passages, and answers with
                page-level citations — so you can check every claim.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/dashboard" className="btn btn-primary px-5 py-3 text-sm">
                  <FileUp className="h-4 w-4" />
                  Upload a PDF
                </Link>
                <a href="#how" className="btn btn-ghost px-5 py-3 text-sm">
                  See how it works
                </a>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Page citations
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> Multi-PDF chat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-400" /> 20 MB per file
                </span>
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-8 rounded-[2rem] bg-gradient-to-tr from-violet-500/15 via-transparent to-blue-500/15 blur-2xl" />
              <div className="relative rounded-2xl border border-app bg-panel p-4 shadow-glow backdrop-blur-xl">
                <div className="flex items-center gap-2 border-b border-app pb-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-xs font-medium text-secondary">
                    documind · conversation
                  </span>
                </div>

                <div className="space-y-3 p-2">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-violet-600 to-blue-600 p-3 text-sm text-white">
                    What does the Pro plan cost?
                  </div>
                  <div className="mr-auto max-w-[92%] rounded-2xl rounded-bl-sm border border-app bg-black/5 p-3 text-sm leading-relaxed text-primary">
                    The Pro plan costs 12 US dollars per month and includes
                    unlimited uploads, 200-page documents, and citation highlighting.
                  </div>
                  <div className="flex flex-wrap gap-2 pl-1">
                    <span className="rounded-md bg-black/10 px-2 py-1 text-[11px] font-medium text-secondary">
                      sample.pdf · p. 1
                    </span>
                    <span className="rounded-md bg-black/10 px-2 py-1 text-[11px] font-medium text-secondary">
                      1 more source
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-3 rounded-xl border border-app bg-black/20 p-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-violet-500/15 text-violet-300">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-primary">
                      sample.pdf
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/20">
                      <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-violet-500 to-blue-500" />
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-secondary">Indexed</span>
                </div>
              </div>

              <div className="absolute -bottom-5 -left-4 hidden rounded-xl border border-app bg-panel-solid px-4 py-3 shadow-lg sm:block">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-secondary">
                  Retrieval
                </div>
                <div className="mt-1 text-sm font-bold text-primary">
                  4 citations · page 1
                </div>
              </div>
              <div className="absolute -right-3 top-10 hidden rounded-xl border border-app bg-panel-solid px-4 py-3 shadow-lg sm:block">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-secondary">
                  Mode
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-emerald-400">
                  <Zap className="h-3.5 w-3.5" /> Grounded
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-app bg-panel/40">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-4 py-8 text-xs font-semibold uppercase tracking-[0.18em] text-secondary lg:px-8">
            <span>Built for</span>
            <span className="text-primary">Students</span>
            <span className="text-primary">Researchers</span>
            <span className="text-primary">Professionals</span>
            <span className="text-primary">Teams</span>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
              Features
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
              Everything you need to interrogate a document.
            </h2>
            <p className="mt-3 text-secondary">
              A real RAG pipeline — not a fake chat over a file. Upload, index,
              ask, and verify.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="panel group rounded-2xl p-5 transition hover:border-[color-mix(in_srgb,var(--accent)_40%,transparent)]"
              >
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet-500/15 to-blue-500/15 text-violet-400 transition group-hover:scale-105">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-primary">
                  {feature.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                  {feature.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="border-y border-app bg-panel/40">
          <div className="mx-auto max-w-7xl px-4 py-20 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
                How it works
              </p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
                From file to cited answer in four steps.
              </h2>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {steps.map((step) => (
                <div key={step.n} className="relative panel rounded-2xl p-5">
                  <span className="text-xs font-bold text-violet-400">{step.n}</span>
                  <h3 className="mt-3 text-base font-bold text-primary">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                    {step.text}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 rounded-xl border border-app bg-black/20 p-4 text-sm leading-relaxed text-secondary">
              <span className="font-semibold text-primary">
                No LLM key yet?
              </span>{" "}
              The app still works in extractive demo mode: it returns the most
              relevant sentences from your documents with page citations. Add an
              OpenAI-compatible endpoint in Settings for full generated answers.
            </div>
          </div>
        </section>

        <section id="start" className="mx-auto max-w-7xl px-4 pb-20 pt-4 lg:px-8 lg:pb-28">
          <div className="relative overflow-hidden rounded-3xl border border-app bg-gradient-to-br from-violet-600/20 via-blue-600/10 to-transparent p-8 text-center sm:p-14">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.15),transparent_60%)]" />
            <div className="relative">
              <h2 className="text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
                Ready to read less and find more?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-secondary">
                Upload your first PDF and ask a question. Citations included.
              </p>
              <div className="mt-7 flex justify-center">
                <Link to="/dashboard" className="btn btn-primary px-6 py-3 text-sm">
                  Go to dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-app">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-xs text-secondary sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div>© {new Date().getFullYear()} DocuMind AI. Your documents, your assistant.</div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5" /> SQLite + vector index
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareText className="h-3.5 w-3.5" /> RAG chat
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
