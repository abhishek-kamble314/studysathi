import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from starlette.datastructures import UploadFile as StarletteUploadFile

from db import (
    clear_session_messages,
    count_session_messages,
    create_session,
    ensure_session,
    get_recent_messages,
    get_session,
    get_session_with_messages,
    init_db,
    list_sessions,
    save_message,
    update_session_meta,
    update_session_title,
)
from export import export_markdown, export_pdf, export_text
from ingest import process_pdf_uploads
from rag import (
    MIN_SIMILARITY,
    OUTSIDE_MATERIAL_REPLY,
    RAGError,
    _fallback_title,
    delete_document,
    generate_grounded_answer,
    generate_session_title,
    list_documents,
    list_subjects,
    normalize_subject,
    retrieve_top_chunks,
)
from voice import VoiceError, transcribe_audio_bytes

load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="StudySathi API",
    description="Multilingual, voice-enabled AI study companion grounded in student PDFs.",
    version="0.4.0",
    lifespan=lifespan,
)

cors_origins_env = os.getenv("CORS_ORIGINS", "http://localhost:5173")
cors_origins = [origin.strip() for origin in cors_origins_env.split(",") if origin.strip()]
vercel_url = (os.getenv("VERCEL_URL") or "").strip()
if vercel_url:
    cors_origins.append(f"https://{vercel_url}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=8000)
    subject: str = Field(default="General", min_length=1, max_length=80)
    language: str = Field(default="English", min_length=1, max_length=40)


class CreateSessionRequest(BaseModel):
    id: str | None = Field(default=None, max_length=128)
    title: str = Field(default="New Chat", min_length=1, max_length=120)
    subject: str = Field(default="General", min_length=1, max_length=80)
    language: str = Field(default="English", min_length=1, max_length=40)


class UpdateSessionRequest(BaseModel):
    subject: str | None = Field(default=None, min_length=1, max_length=80)
    language: str | None = Field(default=None, min_length=1, max_length=40)


@app.exception_handler(RAGError)
async def rag_error_handler(_request: Request, exc: RAGError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.exception_handler(VoiceError)
async def voice_error_handler(_request: Request, exc: VoiceError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.get("/health")
def health_check():
    """Verify the backend service is running."""
    return {"status": "ok", "service": "studysathi-backend"}


@app.get("/api/subjects")
def get_subjects():
    """Return available subjects derived from persisted ChromaDB collections."""
    return {"subjects": list_subjects()}


@app.post("/api/documents/upload")
async def upload_documents(request: Request):
    """Upload one or more PDFs for a subject, extract page text, and index into ChromaDB."""
    form = await request.form()
    subject_val = form.get("subject")
    if not isinstance(subject_val, str) or not subject_val.strip():
        raise HTTPException(status_code=400, detail="A valid 'subject' field is required.")

    # Accept both `files` and `files[]` multipart keys for client compatibility.
    raw_files = [*form.getlist("files[]"), *form.getlist("files")]
    uploads: list[UploadFile] = [
        item for item in raw_files if isinstance(item, (UploadFile, StarletteUploadFile))
    ]

    if not uploads:
        raise HTTPException(status_code=400, detail="No PDF files were provided in 'files[]'.")

    return await process_pdf_uploads(uploads, subject_val)


@app.get("/api/documents")
def get_documents(subject: str = Query(..., min_length=1)):
    """List all indexed PDF files for the requested subject."""
    clean_subject = normalize_subject(subject)
    docs = list_documents(clean_subject)
    return {"subject": clean_subject, "documents": docs}


@app.delete("/api/documents")
def remove_document_query(
    subject: str = Query(..., min_length=1),
    file_name: str = Query(..., min_length=1),
):
    """Delete all indexed chunks for a file in the given subject."""
    clean_subject = normalize_subject(subject)
    deleted_count = delete_document(clean_subject, file_name)
    return {
        "deleted": True,
        "subject": clean_subject,
        "file_name": file_name,
        "chunks_deleted": deleted_count,
    }


@app.delete("/api/documents/{file_name}")
def remove_document_path(
    file_name: str,
    subject: str = Query(..., min_length=1),
):
    """Delete all indexed chunks for a file via path parameter."""
    clean_subject = normalize_subject(subject)
    deleted_count = delete_document(clean_subject, file_name)
    return {
        "deleted": True,
        "subject": clean_subject,
        "file_name": file_name,
        "chunks_deleted": deleted_count,
    }


@app.get("/api/sessions")
def get_sessions():
    """List all saved chat sessions, newest first."""
    init_db()
    return {"sessions": list_sessions()}


@app.post("/api/sessions", status_code=201)
def post_session(payload: CreateSessionRequest | None = None):
    """Create a new persistent chat session."""
    init_db()
    data = payload or CreateSessionRequest()
    clean_subject = normalize_subject(data.subject)
    session = create_session(
        session_id=data.id,
        title=data.title,
        subject=clean_subject,
        language=data.language.strip() or "English",
    )
    return session


@app.get("/api/sessions/{session_id}")
def get_session_thread(session_id: str):
    """Return a session and its full message history."""
    init_db()
    session = get_session_with_messages(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")
    return session


@app.patch("/api/sessions/{session_id}")
def patch_session(session_id: str, payload: UpdateSessionRequest):
    """Update subject or language preference on a saved session."""
    init_db()
    session = get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")
    clean_subject = normalize_subject(payload.subject) if payload.subject else None
    clean_lang = payload.language.strip() if payload.language else None
    update_session_meta(session_id, subject=clean_subject, language=clean_lang)
    return get_session(session_id)


@app.delete("/api/sessions/{session_id}/messages")
def delete_session_messages(session_id: str):
    """Wipe all messages in a session and reset its conversation memory."""
    init_db()
    session = get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")
    deleted = clear_session_messages(session_id)
    return {
        "cleared": True,
        "session_id": session_id,
        "messages_deleted": deleted,
    }


@app.get("/api/sessions/{session_id}/export")
def export_session(
    session_id: str,
    format: str = Query(..., description="Export format: md, txt, or pdf"),
):
    """Export a session's Q&A thread as Markdown, plain text, or ReportLab PDF."""
    init_db()
    fmt = format.strip().lower()
    if fmt not in {"md", "txt", "pdf"}:
        raise HTTPException(
            status_code=400,
            detail="Invalid export format. Supported formats: md, txt, pdf.",
        )

    session = get_session_with_messages(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    if fmt == "md":
        content, media_type, filename = export_markdown(session)
    elif fmt == "txt":
        content, media_type, filename = export_text(session)
    else:
        content, media_type, filename = export_pdf(session)

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/chat")
def chat(payload: ChatRequest):
    """Answer a student question grounded strictly in the subject's uploaded PDFs."""
    session_id = payload.session_id.strip()
    message = payload.message.strip()
    language = payload.language.strip() or "English"
    clean_subject = normalize_subject(payload.subject)

    if not session_id:
        raise HTTPException(status_code=400, detail="session_id cannot be empty.")
    if not message:
        raise HTTPException(status_code=400, detail="message cannot be empty.")

    init_db()
    ensure_session(session_id=session_id, subject=clean_subject, language=language)
    update_session_meta(session_id=session_id, subject=clean_subject, language=language)

    existing_session = get_session(session_id)
    is_first_question = count_session_messages(session_id) == 0 and (
        not existing_session or existing_session.get("title") == "New Chat"
    )
    history = get_recent_messages(session_id, limit=6)

    chunks, best_similarity = retrieve_top_chunks(
        clean_subject, message, top_k=5, language=language
    )
    hit_guardrail = not chunks or best_similarity < MIN_SIMILARITY
    if hit_guardrail:
        answer = OUTSIDE_MATERIAL_REPLY
        sources: list[dict] = []
    else:
        answer, sources = generate_grounded_answer(
            message=message,
            chunks=chunks,
            history=history,
            language=language,
        )

    save_message(session_id, "user", message)
    save_message(session_id, "assistant", answer, sources=sources)

    session_title = existing_session["title"] if existing_session else "New Chat"
    if is_first_question:
        session_title = _fallback_title(message) if hit_guardrail else generate_session_title(message)
        update_session_title(session_id, session_title)

    return {"answer": answer, "sources": sources, "session_title": session_title}


@app.post("/api/voice/transcribe")
async def voice_transcribe(request: Request):
    """Transcribe a push-to-talk audio blob via Groq Whisper."""
    form = await request.form()
    audio_item = form.get("audio") or form.get("file")
    if not isinstance(audio_item, (UploadFile, StarletteUploadFile)):
        raise HTTPException(status_code=400, detail="An audio file field ('audio') is required.")

    language_val = form.get("language")
    language_hint = language_val if isinstance(language_val, str) else None

    audio_bytes = await audio_item.read()
    text = transcribe_audio_bytes(
        audio_bytes=audio_bytes,
        filename=audio_item.filename,
        content_type=audio_item.content_type,
        language_hint=language_hint,
    )
    return {"text": text}
