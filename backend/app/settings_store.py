from __future__ import annotations

import json
import os
from pathlib import Path

from .config import DATA_DIR

PATH = DATA_DIR / "settings.json"

DEFAULTS = {
    "llm_base_url": os.getenv("LLM_BASE_URL", "https://api.openai.com/v1"),
    "llm_api_key": os.getenv("LLM_API_KEY", ""),
    "llm_model": os.getenv("LLM_MODEL", "gpt-4o-mini"),
    "theme": "dark",
}


def _read() -> dict:
    data = dict(DEFAULTS)
    if PATH.exists():
        try:
            data.update(json.loads(PATH.read_text(encoding="utf-8")))
        except Exception:
            pass
    return data


def get() -> dict:
    return _read()


def update(patch: dict) -> dict:
    data = _read()
    for key, value in patch.items():
        if key in DEFAULTS:
            data[key] = value
    PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return data
