from __future__ import annotations

import numpy as np

from .database import SessionLocal
from .models import Chunk, Document


class VectorStore:
    def __init__(self) -> None:
        self.vectors: np.ndarray | None = None
        self.rows: list[dict] = []

    def rebuild(self) -> None:
        db = SessionLocal()
        try:
            rows = (
                db.query(Chunk, Document.filename)
                .join(Document, Document.id == Chunk.document_id)
                .all()
            )
            if not rows:
                self.vectors = None
                self.rows = []
                return
            matrix = np.vstack(
                [np.frombuffer(chunk.embedding, dtype=np.float32) for chunk, _ in rows]
            ).astype(np.float32)
            self.vectors = matrix
            self.rows = [
                {
                    "chunk_id": chunk.id,
                    "document_id": chunk.document_id,
                    "filename": filename,
                    "page": chunk.page_number,
                    "text": chunk.text,
                }
                for chunk, filename in rows
            ]
        finally:
            db.close()

    def search(self, query: np.ndarray, k: int, doc_ids: set[str] | None = None) -> list[dict]:
        if self.vectors is None or not self.rows:
            return []
        scores = self.vectors @ query
        if doc_ids is not None:
            mask = np.array([row["document_id"] in doc_ids for row in self.rows], dtype=bool)
            if not mask.any():
                return []
            scores = np.where(mask, scores, -1.0)
        k = min(k, len(scores))
        if k <= 0:
            return []
        if k < len(scores):
            idx = np.argpartition(-scores, k - 1)[:k]
        else:
            idx = np.arange(len(scores))
        idx = idx[np.argsort(-scores[idx])]
        return [dict(self.rows[i], score=float(scores[i])) for i in idx]


vector_store = VectorStore()
