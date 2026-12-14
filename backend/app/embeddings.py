from __future__ import annotations

import hashlib
import os
import re

import numpy as np

from .config import EMBEDDING_DIM, EMBEDDING_MODEL


def _hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> np.ndarray:
    """Fast deterministic bag-of-words/bigram hash embedding (no download)."""
    vec = np.zeros(dim, dtype=np.float32)
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    features = tokens + [f"{a}_{b}" for a, b in zip(tokens, tokens[1:])]
    for feature in features:
        digest = hashlib.md5(feature.encode("utf-8")).hexdigest()
        vec[int(digest, 16) % dim] += 1.0
    norm = float(np.linalg.norm(vec))
    if norm:
        vec /= norm
    return vec


class HashEmbedder:
    backend = "hash"

    def embed(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
        return np.vstack([_hash_embedding(t) for t in texts]).astype(np.float32)


class Embedder:
    def __init__(self) -> None:
        self.model = None
        self.backend = "hash"
        if EMBEDDING_MODEL:
            try:
                from sentence_transformers import SentenceTransformer

                self.model = SentenceTransformer(EMBEDDING_MODEL)
                self.backend = f"sentence-transformers:{EMBEDDING_MODEL}"
            except Exception as exc:  # pragma: no cover
                print(f"[embeddings] sentence-transformers unavailable: {exc}")

    def embed(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
        if self.model is not None:
            return self.model.encode(texts, normalize_embeddings=True, show_progress_bar=False).astype(np.float32)
        return HashEmbedder().embed(texts)


embedder = Embedder()
