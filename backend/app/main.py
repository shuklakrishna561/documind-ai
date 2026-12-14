from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .database import Base, SessionLocal, engine
from .routers import api
from .vector_store import vector_store

ROOT = Path(__file__).resolve().parents[2]


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    vector_store.rebuild()
    yield


app = FastAPI(title="DocuMind AI", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api.router, prefix="/api")


@app.get("/")
def root():
    index = ROOT / "frontend" / "dist" / "index.html"
    if index.exists():
        return FileResponse(index)
    return {"service": "DocuMind AI", "docs": "/docs", "health": "/api/health"}


dist_dir = ROOT / "frontend" / "dist"


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "Not found"}, status_code=404)
    if dist_dir.exists():
        candidate = (dist_dir / full_path).resolve()
        if dist_dir.resolve() in candidate.parents and candidate.is_file():
            return FileResponse(candidate)
        index = dist_dir / "index.html"
        if index.exists():
            return FileResponse(index)
    return JSONResponse({"detail": "Not found"}, status_code=404)
