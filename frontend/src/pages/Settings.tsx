import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  Moon,
  Save,
  Server,
  Settings as SettingsIcon,
  Sun,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api } from "../api";
import { Notice, cn } from "../components/UI";
import type { Health, Settings as SettingsType } from "../types";

type Notice = { type: "success" | "error"; text: string } | null;

function applyTheme(theme: "dark" | "light") {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("documind-theme", theme);
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [removeKey, setRemoveKey] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    { ok: boolean; message: string } | null
  >(null);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [settingsData, healthData] = await Promise.all([
          api.settings(),
          api.health(),
        ]);
        if (!active) return;
        setSettings(settingsData);
        setHealth(healthData);
        setBaseUrl(settingsData.llmBaseUrl);
        setModel(settingsData.llmModel);
        setTheme(settingsData.theme);
        applyTheme(settingsData.theme);
      } catch (error) {
        if (active) {
          setNotice({
            type: "error",
            text: error instanceof Error ? error.message : "Failed to load settings.",
          });
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function changeTheme(next: "dark" | "light") {
    setTheme(next);
    applyTheme(next);
    try {
      const saved = await api.saveSettings({ theme: next });
      setSettings(saved);
      setNotice({ type: "success", text: `Theme set to ${next} mode.` });
    } catch {
      // Local theme already applied; persistence is best-effort.
    }
  }

  async function save() {
    if (!baseUrl.trim().startsWith("http")) {
      setNotice({ type: "error", text: "LLM base URL must start with http:// or https://" });
      return;
    }
    setSaving(true);
    setTestResult(null);
    try {
      const patch: {
        llm_base_url: string;
        llm_model: string;
        theme: "dark" | "light";
        llm_api_key?: string;
      } = {
        llm_base_url: baseUrl.trim(),
        llm_model: model.trim() || "gpt-4o-mini",
        theme,
      };
      if (removeKey) patch.llm_api_key = "";
      else if (apiKey.trim()) patch.llm_api_key = apiKey.trim();

      const saved = await api.saveSettings(patch);
      setSettings(saved);
      setBaseUrl(saved.llmBaseUrl);
      setModel(saved.llmModel);
      setApiKey("");
      setRemoveKey(false);
      setNotice({ type: "success", text: "Settings saved." });
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Could not save settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await api.testLlm();
      setTestResult({
        ok: Boolean(result.ok),
        message: result.ok
          ? `Connected to ${result.model || "model"} successfully.`
          : result.error || "Connection failed.",
      });
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : "Connection failed.",
      });
    } finally {
      setTesting(false);
    }
  }

  async function clearChats() {
    if (!window.confirm("Delete all chat conversations? This cannot be undone.")) return;
    try {
      await api.deleteAllConversations();
      setNotice({ type: "success", text: "All conversations cleared." });
      const healthData = await api.health();
      setHealth(healthData);
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Could not clear chats.",
      });
    }
  }

  async function clearDocuments() {
    if (!window.confirm("Delete ALL documents and indexed content? This cannot be undone."))
      return;
    try {
      await api.deleteAllDocuments();
      setNotice({ type: "success", text: "All documents deleted." });
      const healthData = await api.health();
      setHealth(healthData);
    } catch (error) {
      setNotice({
        type: "error",
        text: error instanceof Error ? error.message : "Could not delete documents.",
      });
    }
  }

  if (!settings) {
    return <div className="panel h-[50vh] animate-pulse-soft rounded-2xl" />;
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
          Preferences
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-secondary">
          Configure your LLM endpoint, theme, and data management.
        </p>
      </header>

      {notice && <Notice tone={notice.type}>{notice.text}</Notice>}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="panel rounded-2xl p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/10 text-violet-400">
                <SettingsIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-primary">LLM configuration</h2>
                <p className="mt-1 text-sm text-secondary">
                  Any OpenAI-compatible chat completions endpoint works. Leave the
                  API key blank to keep the current key.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-primary">
                  Base URL
                </label>
                <input
                  className="input mt-1 font-mono text-xs"
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="https://api.openai.com/v1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-primary">Model</label>
                <input
                  className="input mt-1 font-mono text-xs"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder="gpt-4o-mini"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-primary">API key</label>
                <input
                  type="password"
                  className="input mt-1 font-mono text-xs"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder={
                    settings.hasApiKey
                      ? `Current key ${settings.apiKeyMasked} — leave blank to keep`
                      : "Enter your API key"
                  }
                />
                <label className="mt-2 flex items-center gap-2 text-xs text-secondary">
                  <input
                    type="checkbox"
                    checked={removeKey}
                    onChange={(event) => setRemoveKey(event.target.checked)}
                    className="h-3.5 w-3.5"
                  />
                  Remove the stored API key
                </label>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                className="btn btn-primary"
                onClick={() => void save()}
                disabled={saving}
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save settings
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => void test()}
                disabled={testing}
              >
                {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Server className="h-4 w-4" />}
                Test connection
              </button>
              {settings.hasApiKey && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Key configured
                </span>
              )}
            </div>

            {testResult && (
              <div
                className={cn(
                  "mt-4 rounded-xl border px-4 py-3 text-sm",
                  testResult.ok
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                )}
              >
                {testResult.message}
              </div>
            )}
          </section>

          <section className="panel rounded-2xl p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500/10 text-blue-400">
                {theme === "dark" ? (
                  <Moon className="h-5 w-5" />
                ) : (
                  <Sun className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-bold text-primary">Theme</h2>
                <p className="mt-1 text-sm text-secondary">
                  The app ships dark-first; switch to a light surface palette
                  when preferred.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(
                [
                  { id: "dark", label: "Dark", description: "Navy canvas, violet accents" },
                  { id: "light", label: "Light", description: "Light canvas, softer surfaces" },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  onClick={() => void changeTheme(option.id)}
                  className={cn(
                    "rounded-xl border p-4 text-left transition",
                    theme === option.id
                      ? "border-violet-500/50 bg-violet-500/10"
                      : "border-app bg-black/5 hover:bg-black/10"
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    {option.id === "dark" ? (
                      <Moon className="h-4 w-4" />
                    ) : (
                      <Sun className="h-4 w-4" />
                    )}
                    {option.label}
                  </div>
                  <p className="mt-1 text-[11px] text-secondary">{option.description}</p>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="panel rounded-2xl p-5">
            <h2 className="text-base font-bold text-primary">Diagnostics</h2>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Documents</span>
                <span className="font-semibold text-primary">{health?.documents ?? 0}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Ready documents</span>
                <span className="font-semibold text-primary">
                  {health?.readyDocuments ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Conversations</span>
                <span className="font-semibold text-primary">
                  {health?.conversations ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Embedding backend</span>
                <span className="max-w-[60%] truncate font-mono font-semibold text-primary">
                  {health?.embeddingBackend ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Chunk size</span>
                <span className="font-semibold text-primary">{health?.chunkSize ?? 900}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">LLM key</span>
                <span
                  className={cn(
                    "font-semibold",
                    health?.llmConfigured ? "text-emerald-400" : "text-amber-400"
                  )}
                >
                  {health?.llmConfigured ? "Configured" : "Demo mode"}
                </span>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-black/5 p-3 text-[11px] leading-relaxed text-secondary">
              <Database className="h-3.5 w-3.5 shrink-0" />
              SQLite stores metadata and chat history locally.
            </div>
          </section>

          <section className="panel rounded-2xl border-rose-500/20 p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h2 className="text-base font-bold text-primary">Danger zone</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-secondary">
              Permanently delete chat history or all documents and indexed
              embeddings.
            </p>
            <div className="mt-4 space-y-2">
              <button
                className="btn btn-ghost w-full justify-start border-rose-500/30 text-rose-300"
                onClick={() => void clearChats()}
              >
                <Trash2 className="h-4 w-4" /> Clear all conversations
              </button>
              <button
                className="btn btn-ghost w-full justify-start border-rose-500/30 text-rose-300"
                onClick={() => void clearDocuments()}
              >
                <Trash2 className="h-4 w-4" /> Delete all documents
              </button>
            </div>
          </section>

          <section className="rounded-2xl bg-gradient-to-br from-violet-500/10 to-blue-500/10 p-5">
            <div className="flex items-center gap-2">
              <UploadCloud className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-bold text-primary">Processing notes</h2>
            </div>
            <ul className="mt-2 space-y-2 text-[11px] leading-relaxed text-secondary">
              <li>· Scanned PDFs need OCR before they can be answered.</li>
              <li>· Files are validated for type, size, and duplicate hashes.</li>
              <li>· Processing runs in the background with progress updates.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
