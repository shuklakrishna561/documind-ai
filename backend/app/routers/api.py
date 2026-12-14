from __future__ import annotations

import hashlib
import threading
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..config import CACHE_DIR, CHUNK_SIZE, MAX_PDF_BYTES, TOP_K, UPLOAD_DIR
from ..database import SessionLocal
from ..embeddings import embedder
from ..llm import answer_with_llm, fallback_answer, test_connection
from ..models import Conversation, Document, Message
from ..services import start_processing
from ..settings_store import get as get_settings
from ..settings_store import update as update_settings
from ..vector_store import vector_store

router = APIRouter()


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def doc_out(doc: Document) -> dict:
    return {
        "id": doc.id,
        "filename": doc.filename,
        "size": doc.size,
        "status": doc.status,
        "stage": doc.stage,
        "progress": doc.progress,
        "pageCount": doc.page_count,
        "charCount": doc.char_count,
        "chunkCount": doc.chunk_count,
        "error": doc.error,
        "createdAt": _iso(doc.created_at),
        "processedAt": _iso(doc.processed_at),
    }


class ChatIn(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    document_ids: Optional[list[str]] = None


class ConversationIn(BaseModel):
    document_ids: Optional[list[str]] = None
    title: Optional[str] = None


class SettingsIn(BaseModel):
    llm_base_url: Optional[str] = None
    llm_model: Optional[str] = None
    llm_api_key: Optional[str] = None
    theme: Optional[str] = None


def _settings_out() -> dict:
    cfg = get_settings()
    key = cfg.get("llm_api_key") or ""
    return {
        "llmBaseUrl": cfg.get("llm_base_url"),
        "llmModel": cfg.get("llm_model"),
        "hasApiKey": bool(key.strip()),
        "apiKeyMasked": ("*" * 8 + key[-4:]) if len(key) > 4 else "",
        "theme": cfg.get("theme", "dark"),
    }


@router.get("/health")
def health():
    with SessionLocal() as db:
        documents = db.query(Document).count()
        ready = db.query(Document).filter(Document.status == "ready").count()
        conversations = db.query(Conversation).count()
    cfg = get_settings()
    return {
        "status": "ok",
        "documents": documents,
        "readyDocuments": ready,
        "conversations": conversations,
        "embeddingBackend": embedder.backend,
        "llmConfigured": bool((cfg.get("llm_api_key") or "").strip()),
        "chunkSize": CHUNK_SIZE,
    }


@router.post("/documents/upload")
async def upload_documents(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No files were uploaded.")

    created_ids: list[str] = []
    duplicates: list[dict] = []

    with SessionLocal() as db:
        for upload in files:
            original_name = upload.filename or "document.pdf"
            safe_name = Path(original_name).name

            if not safe_name.lower().endswith(".pdf"):
                duplicates.append(
                    {"filename": safe_name, "error": "Only PDF files are allowed."}
                )
                continue

            data = await upload.read()
            if len(data) > MAX_PDF_BYTES:
                duplicates.append(
                    {
                        "filename": safe_name,
                        "error": f"File exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB limit.",
                    }
                )
                continue

            digest = hashlib.sha256(data).hexdigest()
            existing = db.query(Document).filter(Document.sha256 == digest).first()
            if existing is not None:
                duplicates.append(
                    {
                        "filename": safe_name,
                        "documentId": existing.id,
                        "error": "This PDF has already been uploaded.",
                    }
                )
                continue

            stored_name = uuid.uuid4().hex + ".pdf"
            (UPLOAD_DIR / stored_name).write_bytes(data)

            doc = Document(
                filename=safe_name,
                stored_name=stored_name,
                sha256=digest,
                size=len(data),
                status="processing",
                stage="uploaded",
                progress=5,
            )
            db.add(doc)
            db.commit()
            db.refresh(doc)
            created_ids.append(doc.id)
            start_processing(doc.id)

    documents = []
    if created_ids:
        with SessionLocal() as db:
            for doc_id in created_ids:
                doc = db.get(Document, doc_id)
                if doc is not None:
                    documents.append(doc_out(doc))

    return {"documents": documents, "duplicates": duplicates}


@router.get("/documents")
def list_documents(
    q: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
):
    with SessionLocal() as db:
        query = db.query(Document)
        if q:
            query = query.filter(Document.filename.icontains(q))
        if status and status != "all":
            query = query.filter(Document.status == status)
        docs = query.order_by(Document.created_at.desc()).offset(offset).limit(limit).all()
        return {"documents": [doc_out(doc) for doc in docs]}


@router.get("/documents/{doc_id}")
def get_document(doc_id: str):
    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        return doc_out(doc)


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: str):
    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        path = UPLOAD_DIR / doc.stored_name
        db.delete(doc)
        db.commit()
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass
    vector_store.rebuild()
    return {"ok": True}


@router.delete("/documents")
def delete_all_documents():
    with SessionLocal() as db:
        docs = db.query(Document).all()
        for doc in docs:
            db.delete(doc)
        db.commit()
    vector_store.rebuild()
    return {"ok": True}


@router.get("/documents/{doc_id}/file")
def download_document(doc_id: str):
    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        path = UPLOAD_DIR / doc.stored_name
        filename = doc.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored file not found.")
    return FileResponse(path, filename=filename, media_type="application/pdf")


@router.get("/documents/{doc_id}/pages")
def document_pages(doc_id: str):
    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        return {"id": doc.id, "pageCount": doc.page_count, "status": doc.status}


@router.get("/documents/{doc_id}/page/{page_no}/text")
def document_page_text(doc_id: str, page_no: int):
    from ..pdf_tools import page_text

    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        if page_no < 1 or page_no > doc.page_count:
            raise HTTPException(status_code=400, detail="Page number out of range.")
        path = UPLOAD_DIR / doc.stored_name
    return {"page": page_no, "text": page_text(path, page_no)}


@router.get("/documents/{doc_id}/page/{page_no}/image")
def document_page_image(doc_id: str, page_no: int, zoom: float = 2.0):
    from ..pdf_tools import render_page

    with SessionLocal() as db:
        doc = db.get(Document, doc_id)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found.")
        if page_no < 1 or page_no > doc.page_count:
            raise HTTPException(status_code=400, detail="Page number out of range.")
        path = UPLOAD_DIR / doc.stored_name
    if not path.exists():
        raise HTTPException(status_code=404, detail="Stored file not found.")

    zoom_key = max(1, min(4, int(round(zoom))))
    cache = CACHE_DIR / f"{doc_id}_{page_no}_{zoom_key}.png"
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(render_page(path, page_no, zoom=zoom_key))
    return FileResponse(cache, media_type="image/png")


@router.get("/conversations")
def list_conversations():
    with SessionLocal() as db:
        conversations = (
            db.query(Conversation).order_by(Conversation.updated_at.desc()).all()
        )
        output = []
        for conv in conversations:
            messages = (
                db.query(Message)
                .filter(Message.conversation_id == conv.id)
                .order_by(Message.created_at.asc())
                .all()
            )
            output.append(
                {
                    "id": conv.id,
                    "title": conv.title,
                    "documentIds": conv.document_ids or [],
                    "createdAt": _iso(conv.created_at),
                    "updatedAt": _iso(conv.updated_at),
                    "messageCount": len(messages),
                    "lastMessage": messages[-1].content[:400] if messages else None,
                }
            )
        return {"conversations": output}


@router.post("/conversations")
def create_conversation(payload: Optional[ConversationIn] = None):
    payload = payload or ConversationIn()
    with SessionLocal() as db:
        conv = Conversation(
            id=uuid.uuid4().hex,
            title=(payload.title or "New chat")[:120],
            document_ids=payload.document_ids or [],
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)
        return {
            "id": conv.id,
            "title": conv.title,
            "documentIds": conv.document_ids,
        }


@router.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: str):
    with SessionLocal() as db:
        conv = db.get(Conversation, conversation_id)
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        messages = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
            .all()
        )
        return {
            "id": conv.id,
            "title": conv.title,
            "documentIds": conv.document_ids or [],
            "messages": [
                {
                    "id": message.id,
                    "role": message.role,
                    "content": message.content,
                    "sources": message.sources or [],
                    "mode": message.mode,
                    "createdAt": _iso(message.created_at),
                }
                for message in messages
            ],
        }


@router.delete("/conversations/{conversation_id}/messages")
def clear_conversation_messages(conversation_id: str):
    with SessionLocal() as db:
        conv = db.get(Conversation, conversation_id)
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        db.query(Message).filter(Message.conversation_id == conv.id).delete(
            synchronize_session=False
        )
        conv.updated_at = __import__("datetime").datetime.utcnow()
        db.commit()
        return {"ok": True}


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str):
    with SessionLocal() as db:
        conv = db.get(Conversation, conversation_id)
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        db.delete(conv)
        db.commit()
    return {"ok": True}


@router.delete("/conversations")
def delete_all_conversations():
    with SessionLocal() as db:
        db.query(Message).delete(synchronize_session=False)
        db.query(Conversation).delete(synchronize_session=False)
        db.commit()
    return {"ok": True}


@router.post("/chat")
def chat(payload: ChatIn):
    question = payload.message.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Message is empty.")

    with SessionLocal() as db:
        conv = (
            db.get(Conversation, payload.conversation_id)
            if payload.conversation_id
            else None
        )
        if conv is None:
            conv = Conversation(
                id=uuid.uuid4().hex,
                title=question[:60] or "New chat",
                document_ids=payload.document_ids or [],
            )
            db.add(conv)
            db.flush()
        else:
            if payload.document_ids:
                merged = list(
                    dict.fromkeys(
                        [* (conv.document_ids or []), *payload.document_ids]
                    )
                )
                conv.document_ids = merged

        selected_ids = conv.document_ids or []
        docs = (
            db.query(Document)
            .filter(Document.id.in_(selected_ids), Document.status == "ready")
            .all()
            if selected_ids
            else []
        )
        if not docs:
            docs = (
                db.query(Document).filter(Document.status == "ready").limit(20).all()
            )
            if docs:
                conv.document_ids = [doc.id for doc in docs]
                db.commit()

        if not docs:
            raise HTTPException(
                status_code=400,
                detail="Upload and process at least one PDF before asking a question.",
            )

        query_vector = embedder.embed([question])[0]
        results = vector_store.search(
            query_vector, k=TOP_K, doc_ids={doc.id for doc in docs}
        )

        history = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
            .all()
        )[-6:]
        history = [
            {"role": message.role, "content": message.content}
            for message in history
        ]

        context_parts: list[str] = []
        sources: list[dict] = []
        for index, result in enumerate(results, start=1):
            context_parts.append(
                f"[{index}] Source: {result['filename']} — page {result['page']}\n"
                f"{result['text'][:2000]}"
            )
            sources.append(
                {
                    "documentId": result["document_id"],
                    "filename": result["filename"],
                    "page": result["page"],
                    "chunkId": result["chunk_id"],
                    "excerpt": result["text"][:500],
                    "score": round(result["score"], 4),
                }
            )

        if not results:
            answer = "I couldn't find this information in your uploaded documents."
            mode = "none"
        else:
            context = "\n\n".join(context_parts)
            generated = answer_with_llm(question, context, history)
            if generated:
                answer = generated
                mode = "llm"
            else:
                answer = fallback_answer(question, results)
                mode = "fallback" if answer else "none"
                if not answer:
                    answer = "I couldn't find this information in your uploaded documents."

        db.add(
            Message(
                conversation_id=conv.id,
                role="user",
                content=question,
                sources=[],
            )
        )
        db.add(
            Message(
                conversation_id=conv.id,
                role="assistant",
                content=answer,
                sources=sources,
                mode=mode,
            )
        )
        conv.updated_at = __import__("datetime").datetime.utcnow()
        db.commit()
        db.refresh(conv)

        if mode == "none":
            sources = []

        return {
            "answer": answer,
            "mode": mode,
            "sources": sources,
            "conversationId": conv.id,
            "title": conv.title,
        }


@router.get("/settings")
def read_settings():
    return _settings_out()


@router.put("/settings")
def save_settings(payload: SettingsIn):
    patch: dict = {}
    if payload.llm_base_url is not None:
        patch["llm_base_url"] = payload.llm_base_url
    if payload.llm_model is not None:
        patch["llm_model"] = payload.llm_model
    if payload.llm_api_key is not None:
        patch["llm_api_key"] = payload.llm_api_key
    if payload.theme is not None:
        patch["theme"] = payload.theme
    update_settings(patch)
    return {"ok": True, **_settings_out()}


@router.post("/settings/test")
def test_llm_settings():
    return test_connection()
