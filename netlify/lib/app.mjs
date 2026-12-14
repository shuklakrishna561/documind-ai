import "./polyfill.mjs";
import crypto from "node:crypto";
import express from "express";
import multer from "multer";
import { store } from "./store.mjs";
import { extractPages } from "./pdf.mjs";
import {
  answerWithLLM,
  buildChunks,
  embed,
  fallbackAnswer,
  searchChunks,
} from "./rag.mjs";

const MAX_FILE_BYTES = Number(process.env.MAX_UPLOAD_MB || 5) * 1024 * 1024;
const TOP_K = 6;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 10 },
});

const app = express();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const wrap = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const router = express.Router();

const DEFAULT_SETTINGS = {
  llmBaseUrl: process.env.LLM_BASE_URL || "https://api.openai.com/v1",
  llmModel: process.env.LLM_MODEL || "gpt-4o-mini",
  llmApiKey: process.env.LLM_API_KEY || "",
  theme: "dark",
};

async function getSettings() {
  const saved = await store.getJSON("settings.json");
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

async function saveSettings(patch) {
  const current = await getSettings();
  const next = {
    ...current,
    ...(patch.llmBaseUrl !== undefined ? { llmBaseUrl: patch.llmBaseUrl } : {}),
    ...(patch.llmModel !== undefined ? { llmModel: patch.llmModel } : {}),
    ...(patch.llmApiKey !== undefined ? { llmApiKey: patch.llmApiKey } : {}),
    ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
  };
  await store.setJSON("settings.json", next);
  return next;
}

function docOut(meta) {
  return {
    id: meta.id,
    filename: meta.filename,
    size: meta.size,
    status: meta.status,
    stage: meta.stage,
    progress: meta.progress,
    pageCount: meta.pageCount,
    charCount: meta.charCount,
    chunkCount: meta.chunkCount,
    error: meta.error,
    createdAt: meta.createdAt,
    processedAt: meta.processedAt,
  };
}

async function listDocs() {
  const keys = await store.list("docs/");
  const docs = [];
  for (const key of keys) {
    if (!key.endsWith("/meta.json")) continue;
    const meta = await store.getJSON(key);
    if (meta) docs.push(meta);
  }
  return docs;
}

async function listConversations() {
  const keys = await store.list("conversations/");
  const conversations = [];
  for (const key of keys) {
    if (!key.endsWith("/meta.json")) continue;
    const meta = await store.getJSON(key);
    if (!meta) continue;
    const messages = (await store.getJSON(`conversations/${meta.id}/messages.json`)) || [];
    conversations.push({
      id: meta.id,
      title: meta.title,
      documentIds: meta.documentIds || [],
      createdAt: meta.createdAt,
      updatedAt: meta.updatedAt,
      messageCount: messages.length,
      lastMessage: messages.length ? messages[messages.length - 1].content.slice(0, 400) : null,
    });
  }
  return conversations.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

async function deleteDoc(id) {
  const keys = await store.list(`docs/${id}/`);
  for (const key of keys) await store.delete(key);
}

async function deleteConversation(id) {
  const keys = await store.list(`conversations/${id}/`);
  for (const key of keys) await store.delete(key);
}

async function readDoc(id) {
  return store.getJSON(`docs/${id}/meta.json`);
}

async function readMessages(id) {
  return (await store.getJSON(`conversations/${id}/messages.json`)) || [];
}

router.get("/health", wrap(async (_req, res) => {
  const docs = await listDocs();
  const conversations = await listConversations();
  const settings = await getSettings();
  res.json({
    status: "ok",
    documents: docs.length,
    readyDocuments: docs.filter((doc) => doc.status === "ready").length,
    conversations: conversations.length,
    embeddingBackend: "hash (netlify)",
    llmConfigured: Boolean((settings.llmApiKey || "").trim()),
    chunkSize: 900,
  });
}));

router.post("/documents/upload", upload.array("files", 10), wrap(async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) throw new HttpError(400, "No files were uploaded.");

  const created = [];
  const duplicates = [];
  const allDocs = await listDocs();

  for (const file of files) {
    const filename = file.originalname || "document.pdf";
    const safeName = filename.split(/[\\/]/).pop() || filename;

    if (!safeName.toLowerCase().endsWith(".pdf")) {
      duplicates.push({ filename: safeName, error: "Only PDF files are allowed." });
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      duplicates.push({
        filename: safeName,
        error: `File exceeds the ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB limit.`,
      });
      continue;
    }

    const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");
    if (allDocs.some((doc) => doc.sha256 === sha256)) {
      duplicates.push({ filename: safeName, error: "This PDF has already been uploaded." });
      continue;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const baseMeta = {
      id,
      filename: safeName,
      size: file.size,
      sha256,
      status: "error",
      stage: "failed",
      progress: 100,
      pageCount: 0,
      charCount: 0,
      chunkCount: 0,
      error: null,
      createdAt: now,
      processedAt: now,
    };

    try {
      const pages = await extractPages(file.buffer);
      const fullText = pages.map((page) => page.text).join("");
      if (!fullText.trim()) {
        throw new Error("No extractable text found. The PDF may be scanned or image-only.");
      }

      const chunks = buildChunks(pages);
      if (chunks.length === 0) throw new Error("No text could be split into chunks.");

      const vectors = embed(chunks.map((chunk) => chunk.text));
      const storedChunks = chunks.map((chunk, index) => ({
        id: chunk.id,
        documentId: id,
        chunkIndex: index,
                page: chunk.page,
                pageNumber: chunk.page,
        text: chunk.text,
        charStart: chunk.start,
        charEnd: chunk.end,
        vector: Array.from(vectors[index]),
        filename: safeName,
      }));

      await store.setBuffer(`docs/${id}/file.pdf`, file.buffer);
      await store.setJSON(`docs/${id}/pages.json`, pages);
      await store.setJSON(`docs/${id}/chunks.json`, storedChunks);

      const meta = {
        ...baseMeta,
        status: "ready",
        stage: "ready",
        progress: 100,
        pageCount: pages.length,
        charCount: fullText.length,
        chunkCount: chunks.length,
        error: null,
        processedAt: new Date().toISOString(),
      };
      await store.setJSON(`docs/${id}/meta.json`, meta);
      created.push(meta);
    } catch (error) {
      const meta = { ...baseMeta, error: String(error.message || error).slice(0, 2000) };
      await store.setJSON(`docs/${id}/meta.json`, meta);
      created.push(meta);
    }
  }

  res.json({ documents: created.map(docOut), duplicates });
}));

router.get("/documents", wrap(async (req, res) => {
  const q = (req.query.q || "").trim().toLowerCase();
  const status = req.query.status || "all";
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  let docs = await listDocs();
  if (q) docs = docs.filter((doc) => doc.filename.toLowerCase().includes(q));
  if (status && status !== "all") docs = docs.filter((doc) => doc.status === status);
  docs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  res.json({
    documents: docs.slice(offset, offset + limit).map(docOut),
  });
}));

router.get("/documents/:id", wrap(async (req, res) => {
  const doc = await readDoc(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found.");
  res.json(docOut(doc));
}));

router.delete("/documents", wrap(async (_req, res) => {
  const docs = await listDocs();
  for (const doc of docs) await deleteDoc(doc.id);
  res.json({ ok: true });
}));

router.delete("/documents/:id", wrap(async (req, res) => {
  const doc = await readDoc(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found.");
  await deleteDoc(doc.id);
  res.json({ ok: true });
}));

router.get("/documents/:id/file", wrap(async (req, res) => {
  const doc = await readDoc(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found.");
  const file = await store.getBuffer(`docs/${doc.id}/file.pdf`);
  if (!file) throw new HttpError(404, "Stored file not found.");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.filename)}"`);
  res.send(file);
}));

router.get("/documents/:id/pages", wrap(async (req, res) => {
  const doc = await readDoc(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found.");
  res.json({ id: doc.id, pageCount: doc.pageCount, status: doc.status });
}));

router.get("/documents/:id/page/:pageNo/text", wrap(async (req, res) => {
  const doc = await readDoc(req.params.id);
  if (!doc) throw new HttpError(404, "Document not found.");
  const pageNo = Number(req.params.pageNo);
  if (!Number.isFinite(pageNo) || pageNo < 1 || pageNo > doc.pageCount) {
    throw new HttpError(400, "Page number out of range.");
  }
  let pages = await store.getJSON(`docs/${doc.id}/pages.json`);
  if (!pages) {
    const file = await store.getBuffer(`docs/${doc.id}/file.pdf`);
    pages = await extractPages(file);
    await store.setJSON(`docs/${doc.id}/pages.json`, pages);
  }
  const page = pages.find((entry) => entry.page === pageNo);
  res.json({ page: pageNo, text: page ? page.text : "" });
}));

router.get("/conversations", wrap(async (_req, res) => {
  res.json({ conversations: await listConversations() });
}));

router.post("/conversations", wrap(async (req, res) => {
  const body = req.body || {};
  const now = new Date().toISOString();
  const meta = {
    id: crypto.randomUUID(),
    title: String(body.title || "New chat").slice(0, 120),
    documentIds: body.document_ids || [],
    createdAt: now,
    updatedAt: now,
  };
  await store.setJSON(`conversations/${meta.id}/meta.json`, meta);
  res.json({ id: meta.id, title: meta.title, documentIds: meta.documentIds });
}));

router.get("/conversations/:id", wrap(async (req, res) => {
  const meta = await store.getJSON(`conversations/${req.params.id}/meta.json`);
  if (!meta) throw new HttpError(404, "Conversation not found.");
  const messages = await readMessages(meta.id);
  res.json({
    id: meta.id,
    title: meta.title,
    documentIds: meta.documentIds || [],
    messages: messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      sources: message.sources || [],
      mode: message.mode || "fallback",
      createdAt: message.createdAt,
    })),
  });
}));

router.delete("/conversations/:id/messages", wrap(async (req, res) => {
  const meta = await store.getJSON(`conversations/${req.params.id}/meta.json`);
  if (!meta) throw new HttpError(404, "Conversation not found.");
  await store.setJSON(`conversations/${meta.id}/messages.json`, []);
  meta.updatedAt = new Date().toISOString();
  await store.setJSON(`conversations/${meta.id}/meta.json`, meta);
  res.json({ ok: true });
}));

router.delete("/conversations/:id", wrap(async (req, res) => {
  const meta = await store.getJSON(`conversations/${req.params.id}/meta.json`);
  if (!meta) throw new HttpError(404, "Conversation not found.");
  await deleteConversation(meta.id);
  res.json({ ok: true });
}));

router.delete("/conversations", wrap(async (_req, res) => {
  const conversations = await listConversations();
  for (const conversation of conversations) await deleteConversation(conversation.id);
  res.json({ ok: true });
}));

router.post("/chat", wrap(async (req, res) => {
  const question = String(req.body?.message || "").trim();
  if (!question) throw new HttpError(400, "Message is empty.");

  let conversation = req.body?.conversation_id
    ? await store.getJSON(`conversations/${req.body.conversation_id}/meta.json`)
    : null;

  if (!conversation) {
    const now = new Date().toISOString();
    conversation = {
      id: crypto.randomUUID(),
      title: question.slice(0, 60) || "New chat",
      documentIds: req.body?.document_ids || [],
      createdAt: now,
      updatedAt: now,
    };
    await store.setJSON(`conversations/${conversation.id}/meta.json`, conversation);
  } else if (req.body?.document_ids?.length) {
    conversation.documentIds = [
      ...new Set([...(conversation.documentIds || []), ...req.body.document_ids]),
    ];
    await store.setJSON(`conversations/${conversation.id}/meta.json`, conversation);
  }

  let selectedIds = conversation.documentIds || [];
  let docs = (await listDocs()).filter(
    (doc) => selectedIds.includes(doc.id) && doc.status === "ready"
  );
  if (docs.length === 0) {
    docs = (await listDocs())
      .filter((doc) => doc.status === "ready")
      .slice(0, 20);
    if (docs.length > 0) {
      conversation.documentIds = docs.map((doc) => doc.id);
      await store.setJSON(`conversations/${conversation.id}/meta.json`, conversation);
    }
  }
  if (docs.length === 0) {
    throw new HttpError(400, "Upload and process at least one PDF before asking a question.");
  }

  const chunks = [];
  for (const doc of docs) {
    const docChunks = await store.getJSON(`docs/${doc.id}/chunks.json`);
        if (docChunks) {
          chunks.push(
            ...docChunks.map((chunk) => ({
              ...chunk,
              page: chunk.page ?? chunk.pageNumber,
            }))
          );
        }
  }

  const queryVector = embed([question])[0];
  const results = searchChunks(chunks, queryVector, TOP_K, new Set(docs.map((doc) => doc.id)));

  const history = (await readMessages(conversation.id)).slice(-6);
  const contextParts = [];
    let sources = [];
  results.forEach((result, index) => {
    contextParts.push(
      `[${index + 1}] Source: ${result.filename} — page ${result.page}\n${result.text.slice(0, 2000)}`
    );
    sources.push({
      documentId: result.documentId,
      filename: result.filename,
      page: result.page,
      chunkId: result.chunkId,
      excerpt: result.text.slice(0, 500),
      score: Number(result.score.toFixed(4)),
    });
  });

  let answer;
  let mode;

  if (results.length === 0) {
    answer = "I couldn't find this information in your uploaded documents.";
    mode = "none";
  } else {
    const settings = await getSettings();
    const generated = await answerWithLLM(
      question,
      contextParts.join("\n\n"),
      history,
      settings
    );
    if (generated) {
      answer = generated;
      mode = "llm";
    } else {
      answer = fallbackAnswer(question, results);
      mode = answer ? "fallback" : "none";
      if (!answer) answer = "I couldn't find this information in your uploaded documents.";
    }
  }

  if (mode === "none") sources = [];

  const messages = await readMessages(conversation.id);
  messages.push(
    { id: crypto.randomUUID(), role: "user", content: question, sources: [], mode: "user", createdAt: new Date().toISOString() },
    {
      id: crypto.randomUUID(),
      role: "assistant",
      content: answer,
      sources,
      mode,
      createdAt: new Date().toISOString(),
    }
  );
  await store.setJSON(`conversations/${conversation.id}/messages.json`, messages);
  conversation.updatedAt = new Date().toISOString();
  await store.setJSON(`conversations/${conversation.id}/meta.json`, conversation);

  res.json({
    answer,
    mode,
    sources,
    conversationId: conversation.id,
    title: conversation.title,
  });
}));

router.get("/settings", wrap(async (_req, res) => {
  const settings = await getSettings();
  const key = settings.llmApiKey || "";
  res.json({
    llmBaseUrl: settings.llmBaseUrl,
    llmModel: settings.llmModel,
    hasApiKey: key.trim().length > 0,
    apiKeyMasked: key.length > 4 ? "*".repeat(8) + key.slice(-4) : "",
    theme: settings.theme,
  });
}));

router.put("/settings", wrap(async (req, res) => {
  const body = req.body || {};
  const saved = await saveSettings({
    llmBaseUrl: body.llm_base_url,
    llmModel: body.llm_model,
    llmApiKey: body.llm_api_key,
    theme: body.theme,
  });
  const key = saved.llmApiKey || "";
  res.json({
    ok: true,
    llmBaseUrl: saved.llmBaseUrl,
    llmModel: saved.llmModel,
    hasApiKey: key.trim().length > 0,
    apiKeyMasked: key.length > 4 ? "*".repeat(8) + key.slice(-4) : "",
    theme: saved.theme,
  });
}));

router.post("/settings/test", wrap(async (_req, res) => {
  const settings = await getSettings();
  const apiKey = (settings.llmApiKey || "").trim();
  if (!apiKey) {
    res.json({ ok: false, error: "No API key configured. Add one in Settings." });
    return;
  }
  try {
    const response = await fetch(chatUrl(settings.llmBaseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: settings.llmModel || "gpt-4o-mini",
        messages: [{ role: "user", content: "Reply with OK" }],
        max_tokens: 5,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      res.json({
        ok: false,
        error: `HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`,
      });
      return;
    }
    res.json({ ok: true, model: settings.llmModel });
  } catch (error) {
    res.json({ ok: false, error: error.message });
  }
}));

app.use(express.json({ limit: "2mb" }));

// Both mounted so the same app works with/without the /api prefix
// (local server vs Netlify redirect).
app.use("/api", router);
app.use(router);

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE"
      ? `File exceeds the ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB limit.`
      : err.message;
    res.status(400).json({ detail: message });
    return;
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ detail: err.message || "Internal server error" });
});

export { app };
