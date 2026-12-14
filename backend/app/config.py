from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.getenv("DOCUMIND_DATA", ROOT / "data"))
UPLOAD_DIR = DATA_DIR / "uploads"
CACHE_DIR = DATA_DIR / "cache"
DB_PATH = DATA_DIR / "documind.db"

for _p in (DATA_DIR, UPLOAD_DIR, CACHE_DIR):
    _p.mkdir(parents=True, exist_ok=True)

MAX_PDF_MB = int(os.getenv("MAX_PDF_MB", "20"))
MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024
CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "900"))
CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "150"))
TOP_K = int(os.getenv("TOP_K", "6"))
EMBEDDING_DIM = int(os.getenv("EMBEDDING_DIM", "512"))
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "").strip()
