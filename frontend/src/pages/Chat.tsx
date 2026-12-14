import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  MessagesSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { ModeBadge, SourceList, cn } from "../components/UI";
import type { Conversation, Document, Message, Source } from "../types";

const SUGGESTIONS = [
  "What are the key points of this document?",
  "Summarize the main topics.",
  "What dates, figures, or deadlines are mentioned?",
  "What are the next steps or recommendations?",
];

function time(value: string): string {
  try {
    return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function Chat() {
  const [docs, setDocs] = useState<Document[]>([]);
  const [convos, setConvs] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showDocs, setShowDocs] = useState(true);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const bottomRef = useRef<HTMLDivElement>(null);

  const readyDocs = docs.filter((doc) => doc.status === "ready");

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [docData, convoData] = await Promise.all([
          api.documents("", "all"),
          api.conversations(),
        ]);
        if (!active) return;
        setDocs(docData.documents);
        setConvs(convoData.conversations);

        const ready = docData.documents.filter((doc) => doc.status === "ready");
        const conversationParam = searchParams.get("c");
        const documentParam = (searchParams.get("docs") || "")
          .split(",")
          .filter(Boolean);

        if (conversationParam) {
          const conversation = await api.getConversation(conversationParam);
          if (!active) return;
          setConversationId(conversation.id);
          setMessages(
            conversation.messages.map((message) => ({
              ...message,
              sources: message.sources || [],
            }))
          );
          setSelectedDocIds(
            conversation.documentIds.length
              ? conversation.documentIds.filter((id) =>
                  ready.some((doc) => doc.id === id)
                )
              : ready[0]
              ? [ready[0].id]
              : []
          );
        } else {
          const valid = documentParam.filter((id) =>
            ready.some((doc) => doc.id === id)
          );
          setSelectedDocIds(valid.length ? valid : ready[0] ? [ready[0].id] : []);
          setConversationId(null);
          setMessages([]);
        }
      } catch (error) {
        if (active) {
          setError(error instanceof Error ? error.message : "Failed to load chat.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
    // Initial load only; conversation selection is handled by the handlers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  const activeDocCount = selectedDocIds.length;

  const toggleDoc = (id: string) => {
    setSelectedDocIds((current) =>
      current.includes(id)
        ? current.filter((docId) => docId !== id)
        : [...current, id]
    );
  };

  async function loadConversation(id: string) {
    try {
      const conversation = await api.getConversation(id);
      setConversationId(conversation.id);
      setMessages(
        conversation.messages.map((message) => ({
          ...message,
          sources: message.sources || [],
        }))
      );
      setSelectedDocIds(
        conversation.documentIds.filter((docId) =>
          docs.some((doc) => doc.id === docId && doc.status === "ready")
        )
      );
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to load conversation.");
    }
  }

  async function send(value?: string) {
    const content = (value ?? input).trim();
    if (!content || sending) return;
    if (selectedDocIds.length === 0) {
      setError("Select at least one PDF before asking a question.");
      return;
    }

    setSending(true);
    setError("");
    const userMessage: Message = {
      id: `local-${Date.now()}`,
      role: "user",
      content,
      sources: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, userMessage]);
    setInput("");

    try {
      const response = await api.chat({
        message: content,
        conversationId: conversationId || undefined,
        documentIds: selectedDocIds,
      });
      const assistantMessage: Message = {
        id: `local-${Date.now()}-answer`,
        role: "assistant",
        content: response.answer,
                sources: response.sources,
                mode: response.mode,
                createdAt: new Date().toISOString(),
              };
      setMessages((current) => [...current, assistantMessage]);
      setConversationId(response.conversationId);
      const convoData = await api.conversations();
      setConvs(convoData.conversations);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to send message.");
      setMessages((current) => current.filter((item) => item.id !== userMessage.id));
    } finally {
      setSending(false);
    }
  }

  async function clearConversation() {
    try {
      if (conversationId) await api.clearConversationMessages(conversationId);
      setMessages([]);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not clear chat.");
    }
  }

  async function removeConversation(id: string) {
    try {
      await api.deleteConversation(id);
      const convoData = await api.conversations();
      setConvs(convoData.conversations);
      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not delete chat.");
    }
  }

  const sourcesFor = (message: Message) => message.sources as Source[];

  const conversationTitle = useMemo(() => {
    if (!conversationId) return "New chat";
    return convos.find((convo) => convo.id === conversationId)?.title || "Chat";
  }, [conversationId, convos]);

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <div className="panel h-[600px] animate-pulse-soft rounded-2xl" />
        <div className="panel h-[600px] animate-pulse-soft rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-4">
        <div className="panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-primary">Conversations</h2>
            <button
              className="icon-btn h-8 w-8"
              onClick={() => {
                setConversationId(null);
                setMessages([]);
                setError("");
              }}
              title="New chat"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {convos.length === 0 && (
              <p className="rounded-xl border border-app bg-black/5 p-3 text-xs text-secondary">
                No chats yet. Start one with any document.
              </p>
            )}
            {convos.map((convo) => (
              <div key={convo.id} className="group relative">
                <button
                  onClick={() => void loadConversation(convo.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition",
                    conversationId === convo.id
                      ? "border-violet-500/40 bg-violet-500/10"
                      : "border-app bg-black/5 hover:bg-black/10"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <MessagesSquare className="h-3.5 w-3.5 shrink-0 text-secondary" />
                    <span className="truncate text-xs font-semibold text-primary">
                      {convo.title}
                    </span>
                  </div>
                  <div className="mt-1 pl-5 text-[11px] text-secondary">
                    {convo.messageCount} messages
                  </div>
                </button>
                <button
                  className="icon-btn absolute right-2 top-2 h-6 w-6 opacity-0 transition group-hover:opacity-100"
                  onClick={() => void removeConversation(convo.id)}
                  aria-label="Delete conversation"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-xl bg-gradient-to-br from-violet-500/10 to-blue-500/10 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              {conversationTitle}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">
              Answers stay grounded in the selected PDFs, with page citations.
            </p>
          </div>
        </div>

        <div className="panel rounded-2xl p-4">
          <button
            className="flex w-full items-center justify-between"
            onClick={() => setShowDocs((value) => !value)}
          >
            <span className="text-sm font-bold text-primary">
              Documents ({activeDocCount})
            </span>
            <span className="text-secondary">{showDocs ? "−" : "+"}</span>
          </button>
          {showDocs && (
            <div className="mt-3 max-h-[40vh] space-y-1.5 overflow-y-auto pr-1">
              {docs.length === 0 && (
                <p className="text-xs text-secondary">
                  No documents. Upload one first.
                </p>
              )}
              {docs.map((doc) => {
                const selected = selectedDocIds.includes(doc.id);
                const ready = doc.status === "ready";
                return (
                  <button
                    key={doc.id}
                    onClick={() => toggleDoc(doc.id)}
                    disabled={!ready}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs transition",
                      ready ? "cursor-pointer" : "cursor-not-allowed opacity-50",
                      selected
                        ? "bg-violet-500/15 text-violet-300"
                        : "text-secondary hover:bg-black/5"
                    )}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{doc.filename}</span>
                    {selected && <Check className="ml-auto h-3.5 w-3.5" />}
                    {!ready && (
                      <span className="ml-auto text-[10px] uppercase">{doc.status}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      <section className="panel flex min-h-[640px] flex-col overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-app px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 text-violet-400">
              <MessagesSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-primary">{conversationTitle}</h1>
              <p className="text-[11px] text-secondary">
                {activeDocCount} document{activeDocCount === 1 ? "" : "s"} · RAG grounded
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="btn btn-ghost h-9 px-3 text-xs"
              onClick={() => void clearConversation()}
              disabled={messages.length === 0}
            >
              Clear chat
            </button>
            <Link
              to="/dashboard"
              className="btn btn-ghost h-9 px-3 text-xs"
            >
              Docs
            </Link>
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {readyDocs.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-sm text-center">
              <FileText className="mx-auto h-10 w-10 text-secondary" />
              <h2 className="mt-3 text-base font-bold text-primary">
                No ready PDFs to chat with
              </h2>
              <p className="mt-1 text-sm text-secondary">
                Upload and process a document from the dashboard to start asking questions.
              </p>
              <a href="/dashboard" className="btn btn-primary mt-4">
                Go to dashboard
              </a>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-5">
            <div className="mx-auto flex max-w-3xl flex-col gap-4">
              {messages.length === 0 && (
                <div className="py-8 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 text-violet-400">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-primary">
                    Ask your document anything
                  </h2>
                  <p className="mx-auto mt-1 max-w-md text-sm text-secondary">
                    The answer is retrieved from your PDFs and accompanied by
                    page-level sources. Choose documents in the panel on the left.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        onClick={() => void send(suggestion)}
                        disabled={sending}
                        className="rounded-full border border-app bg-black/5 px-3 py-1.5 text-xs text-secondary transition hover:border-[color-mix(in_srgb,var(--accent)_40%,transparent)] hover:text-primary"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message) => {
                if (message.role === "user") {
                  return (
                    <div
                      key={message.id}
                      className="flex flex-col items-end gap-1"
                    >
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-violet-600 to-blue-600 p-3.5 text-sm leading-relaxed text-white shadow-lg">
                        {message.content}
                      </div>
                      <span className="text-[10px] text-secondary">
                        {time(message.createdAt)}
                      </span>
                    </div>
                  );
                }

                return (
                  <div key={message.id} className="flex flex-col items-start gap-1">
                    <div className="max-w-[88%] rounded-2xl rounded-bl-sm border border-app bg-black/[0.03] p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <ModeBadge mode={message.mode || "fallback"} />
                        <span className="text-[10px] text-secondary">
                          {time(message.createdAt)}
                        </span>
                      </div>
                      <div className="chat-prose text-sm leading-relaxed text-primary">
                        {message.content}
                      </div>
                      <SourceList
                        sources={message.sources || []}
                        onOpen={(source) =>
                          navigate(
                            `/pdf/${source.documentId}?page=${source.page}`
                          )
                        }
                      />
                    </div>
                    <span className="text-[10px] text-secondary">
                      DocuMind AI · {time(message.createdAt)}
                    </span>
                  </div>
                );
              })}

              {sending && (
                <div className="flex flex-col items-start gap-1">
                  <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-app bg-black/[0.03] p-4">
                    <div className="flex gap-1">
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-violet-400" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-violet-400" />
                      <span className="typing-dot h-1.5 w-1.5 rounded-full bg-violet-400" />
                    </div>
                    <span className="text-xs text-secondary">
                      Searching documents…
                    </span>
                  </div>
                  <span className="text-[10px] text-secondary">DocuMind AI</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>
        )}

        {readyDocs.length > 0 && (
          <form
            className="border-t border-app p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                className="input max-h-32 resize-none py-3"
                rows={2}
                placeholder="Ask a question about your PDFs…"
                value={input}
                disabled={sending}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
              <button
                type="submit"
                className="btn btn-primary h-11 shrink-0 px-4"
                disabled={sending || !input.trim()}
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            <p className="mt-2 text-[10px] text-secondary">
              Answers are grounded in the selected documents. Press Enter to send,
              Shift + Enter for a new line.
            </p>
          </form>
        )}
      </section>
    </div>
  );
}
