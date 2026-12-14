from __future__ import annotations

import re
from pathlib import Path

import pymupdf


def _clean(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n(?!\n)", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages(path: str | Path) -> list[tuple[int, str]]:
    pages: list[tuple[int, str]] = []
    doc = pymupdf.open(path)
    try:
        for index, page in enumerate(doc, start=1):
            pages.append((index, _clean(page.get_text("text") or "")))
    finally:
        doc.close()
    return pages


def page_text(path: str | Path, page_no: int) -> str:
    doc = pymupdf.open(path)
    try:
        return doc.load_page(page_no - 1).get_text("text") or ""
    finally:
        doc.close()


def render_page(path: str | Path, page_no: int, zoom: float = 2.0) -> bytes:
    doc = pymupdf.open(path)
    try:
        page = doc.load_page(page_no - 1)
        pixmap = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        return pixmap.tobytes("png")
    finally:
        doc.close()
