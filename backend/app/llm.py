from __future__ import annotations

import re

import httpx

from .settings_store import get

SYSTEM_PROMPT = """You are DocuMind AI, a rigorous document assistant.
Answer ONLY using the provided context. Do not use outside knowledge.
Every factual statement must cite the source filename and page, e.g. (filename.pdf, p. 3).
If the context does not contain the answer, reply exactly:
I couldn't find this information in your uploaded documents.
Be concise, structured, and accurate. Never invent facts, quotes, or page numbers."""


def _chat_url(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    if base.endswith("/v1"):
        return base + "/chat/completions"
    return base + "/v1/chat/completions"


def answer_with_llm(
    question: str,
    context: str,
    history: list[dict],
) -> str | None:
    cfg = get()
    api_key = (cfg.get("llm_api_key") or "").strip()
    if not api_key:
        return None
    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for message in history[-6:]:
        role = message.get("role")
        if role in ("user", "assistant"):
            messages.append({"role": role, "content": message.get("content", "")[:2000]})
    messages.append(
        {
            "role": "user",
            "content": f"Context:\n{context}\n\nQuestion: {question}",
        }
    )
    payload = {
        "model": cfg.get("llm_model") or "gpt-4o-mini",
        "messages": messages,
        "temperature": 0.2,
    }
    try:
        with httpx.Client(timeout=90) as client:
            response = client.post(
                _chat_url(cfg.get("llm_base_url") or "https://api.openai.com/v1"),
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            if response.status_code >= 400:
                print(f"[llm] HTTP {response.status_code}: {response.text[:300]}")
                return None
            data = response.json()
            return data["choices"][0]["message"]["content"].strip()
    except Exception as exc:
        print(f"[llm] request failed: {exc}")
        return None


STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "then", "than", "to", "of",
    "in", "on", "at", "for", "with", "is", "are", "was", "were", "be", "been",
    "it", "this", "that", "these", "those", "i", "you", "we", "they", "my",
    "your", "our", "their", "what", "which", "who", "whom", "when", "where",
    "why", "how", "can", "could", "would", "should", "about", "into", "over",
}


def _terms(text: str) -> set[str]:
    return {
        word
        for word in re.findall(r"[a-z0-9]+", text.lower())
        if word not in STOPWORDS and len(word) > 1
    }


SYNONYMS = {
    "price": {"cost", "costs", "pricing", "usd", "dollar", "dollars", "fee", "fees"},
    "cost": {"price", "pricing", "usd", "dollar", "dollars", "fee", "fees"},
    "plans": {"plan", "pricing"},
    "plan": {"plans", "pricing"},
    "pdf": {"document", "documents"},
}

GENERIC = {
    "price",
    "prices",
    "cost",
    "costs",
    "pricing",
    "plan",
    "plans",
    "document",
    "documents",
    "pdf",
    "information",
    "details",
    "about",
    "many",
    "much",
    "value",
    "values",
    "fee",
    "fees",
    "term",
    "terms",
    "support",
    "service",
    "services",
    "company",
    "product",
    "products",
    "user",
    "users",
    "account",
    "accounts",
}


def _bigrams(text: str) -> set[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return {" ".join(tokens[i : i + 2]) for i in range(len(tokens) - 1)}


def fallback_answer(question: str, results: list[dict]) -> str | None:
    """Deterministic extractive fallback: best matching sentences + citations."""
    query_terms = _terms(question)
    if not query_terms:
        return None
    expanded = set(query_terms)
    for term in list(query_terms):
        expanded.update(SYNONYMS.get(term, set()))
    query_bigrams = _bigrams(question)
    core_terms = query_terms - GENERIC
    scored: list[tuple[int, dict, str]] = []
    for result in results:
        sentences = re.split(r"(?<=[.!?])\s+|\n+", result["text"])
        for sentence in sentences:
            sentence = sentence.strip()
            if len(sentence) < 25:
                continue
            sentence_terms = _terms(sentence)
            if not sentence_terms:
                continue
            if core_terms and not (core_terms & sentence_terms):
                continue
            score = len(expanded & sentence_terms) * 2
            score += len(query_bigrams & _bigrams(sentence))
            if score:
                scored.append((score, result, sentence))
    if not scored:
        return None
    scored.sort(key=lambda item: (-item[0], -len(item[1]["text"])))
    seen_chunks: set[str] = set()
    seen_sentences: set[str] = set()
    parts: list[str] = []
    for score, result, sentence in scored:
        if result["chunk_id"] in seen_chunks:
            continue
        normalized = " ".join(sentence.lower().split())
        if normalized in seen_sentences:
            continue
        seen_chunks.add(result["chunk_id"])
        seen_sentences.add(normalized)
        parts.append(f"• {sentence}\n  — {result['filename']}, p. {result['page']}")
        if len(parts) >= 4:
            break
    return "Here is what I found in your uploaded documents:\n\n" + "\n\n".join(parts)


def test_connection() -> dict:
    cfg = get()
    api_key = (cfg.get("llm_api_key") or "").strip()
    if not api_key:
        return {"ok": False, "error": "No API key configured. Add one in Settings."}
    try:
        with httpx.Client(timeout=30) as client:
            response = client.post(
                _chat_url(cfg.get("llm_base_url") or "https://api.openai.com/v1"),
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": cfg.get("llm_model") or "gpt-4o-mini",
                    "messages": [{"role": "user", "content": "Reply with OK"}],
                    "max_tokens": 5,
                },
            )
            if response.status_code >= 400:
                return {
                    "ok": False,
                    "error": f"HTTP {response.status_code}: {response.text[:300]}",
                }
            return {"ok": True, "model": cfg.get("llm_model")}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
