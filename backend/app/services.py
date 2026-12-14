from __future__ import annotations

import hashlib
import re
import threading
import uuid
from pathlib import Path

import numpy as np

from .config import CACHE_DIR, CHUNK_OVERLAP, CHUNK_SIZE, UPLOAD_DIR
from .database import SessionLocal
from .embeddings import embedder
from .models import Chunk, Document
from .pdf_tools import extract_pages
from .vector_store import vector_store


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def build_chunks(
    pages: list[tuple[int, str]],
    size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP,
) -> list[dict]:
    chunks: list[dict] = []
    for page_no, raw in pages:
        text = raw.replace("\r\n", "\n").strip()
        if not text:
            continue
        text = re.sub(r"[ \t]+", " ", text)
        start = 0
        while start < len(text):
            end = min(start + size, len(text))
            if end < len(text):
                window = text[start:end]
                cut = max(window.rfind(". ", max(0, size - 300)), window.rfind("\n", max(0, size - 300)))
                if cut >= int(size * 0.5):
                    end = start + cut + 1
            piece = text[start:end].strip()
            if len(piece) >= 40:
                chunks.append(
                    {
                        "id": uuid.uuid4().hex,
                        "page": page_no,
                        "text": piece,
                        "start": start,
                        "end": end,
                    }
                )
            if end >= len(text):
                break
            start = max(end - overlap, start + 1)
    return chunks


def process_document(doc_id: str) -> None:
    db = SessionLocal()
    try:
        doc = db.get(Document, doc_id)
        if doc is None:
            return
        doc.status = "processing"
        doc.stage = "extracting"
        doc.progress = 10
        doc.error = None
        db.commit()

        path = UPLOAD_DIR / doc.stored_name
        pages = extract_pages(path)
        full_text = "".join(text for _, text in pages)
        if not full_text.strip():
            raise ValueError(
                "No extractable text found. The PDF may be scanned or image-only."
            )

        doc.stage = "chunking"
        doc.progress = 40
        db.commit()

        chunks = build_chunks(pages)
        if not chunks:
            raise ValueError("No text could be split into chunks.")

        doc.stage = "embedding"
        doc.progress = 60
        db.commit()

        vectors = embedder.embed([chunk["text"] for chunk in chunks])

        db.query(Chunk).filter(Chunk.document_id == doc_id).delete(
            synchronize_session=False
        )
        for index, (chunk, vector) in enumerate(zip(chunks, vectors)):
            db.add(
                Chunk(
                    id=chunk["id"],
                    document_id=doc_id,
                    chunk_index=index,
                    page_number=chunk["page"],
                    text=chunk["text"],
                    char_start=chunk["start"],
                    char_end=chunk["end"],
                    embedding=np.asarray(vector, dtype=np.float32).tobytes(),
                )
            )

        doc.page_count = len(pages)
        doc.char_count = len(full_text)
        doc.chunk_count = len(chunks)
        doc.stage = "indexing"
        doc.progress = 90
        db.commit()

        vector_store.rebuild()

        doc.status = "ready"
        doc.stage = "ready"
        doc.progress = 100
        doc.processed_at = __import__("datetime").datetime.utcnow()
    except Exception as exc:
        doc.status = "error"
        doc.stage = "failed"
        doc.progress = 0
        doc.error = str(exc)[:2000]
    finally:
        db.commit()
        db.close()


def start_processing(doc_id: str) -> None:
    threading.Thread(target=process_document, args=(doc_id,), daemon=True).start()
