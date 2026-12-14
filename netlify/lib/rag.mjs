import crypto from "node:crypto";

export const CHUNK_SIZE = 900;
export const CHUNK_OVERLAP = 150;
export const EMBEDDING_DIM = 512;
export const TOP_K = 6;

export function buildChunks(pages) {
  const chunks = [];
  for (const { page, text } of pages) {
    let source = text.replace(/\r\n/g, "\n").trim();
    if (!source) continue;
    source = source.replace(/[ \t]+/g, " ");
    let start = 0;
    while (start < source.length) {
      let end = Math.min(start + CHUNK_SIZE, source.length);
      if (end < source.length) {
        const window = source.slice(start, end);
        const cut = Math.max(
          window.lastIndexOf(". ", Math.max(0, CHUNK_SIZE - 300)),
          window.lastIndexOf("\n", Math.max(0, CHUNK_SIZE - 300))
        );
        if (cut >= Math.floor(CHUNK_SIZE * 0.5)) end = start + cut + 1;
      }
      const piece = source.slice(start, end).trim();
      if (piece.length >= 40) {
        chunks.push({
          id: crypto.randomUUID(),
          page,
          text: piece,
          start,
          end,
        });
      }
      if (end >= source.length) break;
      start = Math.max(end - CHUNK_OVERLAP, start + 1);
    }
  }
  return chunks;
}

function hashEmbedding(text) {
  const vector = new Float32Array(EMBEDDING_DIM);
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  const features = [
    ...tokens,
    ...tokens.slice(0, -1).map((token, index) => `${token}_${tokens[index + 1]}`),
  ];
  for (const feature of features) {
    const hex = crypto.createHash("md5").update(feature).digest("hex");
    const index = parseInt(hex.slice(0, 8), 16) % EMBEDDING_DIM;
    vector[index] += 1;
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (norm > 0) {
    for (let index = 0; index < EMBEDDING_DIM; index += 1) vector[index] /= norm;
  }
  return vector;
}

export function embed(texts) {
  return texts.map(hashEmbedding);
}

export function searchChunks(chunks, queryVector, k = TOP_K, documentIds) {
  const results = [];
  for (const chunk of chunks) {
    if (documentIds && !documentIds.has(chunk.documentId)) continue;
    let score = 0;
    for (let index = 0; index < EMBEDDING_DIM; index += 1) {
      score += chunk.vector[index] * queryVector[index];
    }
    results.push({ ...chunk, score });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, k);
}

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "to", "of",
  "in", "on", "at", "for", "with", "is", "are", "was", "were", "be", "been",
  "it", "this", "that", "these", "those", "i", "you", "we", "they", "my",
  "your", "our", "their", "what", "which", "who", "whom", "when", "where",
  "why", "how", "can", "could", "would", "should", "about", "into", "over",
]);

const SYNONYMS = {
  price: new Set(["cost", "costs", "pricing", "usd", "dollar", "dollars", "fee", "fees"]),
  cost: new Set(["price", "pricing", "usd", "dollar", "dollars", "fee", "fees"]),
  plans: new Set(["plan", "pricing"]),
  plan: new Set(["plans", "pricing"]),
  pdf: new Set(["document", "documents"]),
};

const GENERIC = new Set([
  "price", "prices", "cost", "costs", "pricing", "plan", "plans", "document",
  "documents", "pdf", "information", "details", "about", "many", "much",
  "value", "values", "fee", "fees", "term", "terms", "support", "service",
  "services", "company", "product", "products", "user", "users", "account",
  "accounts",
]);

function terms(text) {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9]+/g) || []).filter(
      (word) => !STOPWORDS.has(word) && word.length > 1
    )
  );
}

function bigrams(text) {
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  const out = new Set();
  for (let index = 0; index < tokens.length - 1; index += 1) {
    out.add(`${tokens[index]} ${tokens[index + 1]}`);
  }
  return out;
}

export function fallbackAnswer(question, results) {
  const queryTerms = terms(question);
  if (queryTerms.size === 0) return null;
  const expanded = new Set(queryTerms);
    for (const term of queryTerms) {
      for (const synonym of SYNONYMS[term] || []) expanded.add(synonym);
    }
  const queryBigrams = bigrams(question);
  const coreTerms = new Set([...queryTerms].filter((word) => !GENERIC.has(word)));

  const scored = [];
  for (const result of results) {
    const sentences = result.text.split(/(?<=[.!?])\s+|\n+/);
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (sentence.length < 25) continue;
      const sentenceTerms = terms(sentence);
      if (sentenceTerms.size === 0) continue;
      if (coreTerms.size > 0 && ![...coreTerms].some((word) => sentenceTerms.has(word))) {
        continue;
      }
      let score = [...expanded].filter((word) => sentenceTerms.has(word)).length * 2;
      score += [...bigrams(sentence)].filter((word) => queryBigrams.has(word)).length;
      if (score > 0) scored.push({ score, result, sentence });
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score || b.result.text.length - a.result.text.length);

  const seenChunks = new Set();
  const seenSentences = new Set();
  const parts = [];
  for (const { result, sentence } of scored) {
    if (seenChunks.has(result.chunkId)) continue;
    const normalized = sentence.toLowerCase().replace(/\s+/g, " ");
    if (seenSentences.has(normalized)) continue;
    seenChunks.add(result.chunkId);
    seenSentences.add(normalized);
    parts.push(`• ${sentence}\n  — ${result.filename}, p. ${result.page}`);
    if (parts.length >= 4) break;
  }
  if (parts.length === 0) return null;
  return `Here is what I found in your uploaded documents:\n\n` + parts.join("\n\n");
}

export function chatUrl(baseUrl) {
  const base = baseUrl.replace(/\/+$/, "");
  if (base.endsWith("/chat/completions")) return base;
  if (base.endsWith("/v1")) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

export async function answerWithLLM(question, context, history, settings) {
  const apiKey = (settings.llmApiKey || "").trim();
  if (!apiKey) return null;

  const system = [
    "You are DocuMind AI, a rigorous document assistant.",
    "Answer ONLY using the provided context. Do not use outside knowledge.",
    "Every factual statement must cite the source filename and page, e.g. (filename.pdf, p. 3).",
    "If the context does not contain the answer, reply exactly:",
    "I couldn't find this information in your uploaded documents.",
    "Be concise, structured, and accurate. Never invent facts, quotes, or page numbers.",
  ].join("\n");

  const messages = [{ role: "system", content: system }];
  for (const message of history.slice(-6)) {
    if (message.role === "user" || message.role === "assistant") {
      messages.push({
        role: message.role,
        content: String(message.content || "").slice(0, 2000),
      });
    }
  }
  messages.push({
    role: "user",
    content: `Context:\n${context}\n\nQuestion: ${question}`,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(chatUrl(settings.llmBaseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: settings.llmModel || "gpt-4o-mini",
        messages,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error(`[llm] HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
      return null;
    }
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch (error) {
    console.error("[llm] request failed:", error.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
