from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.datastructures import UploadFile as StarletteUploadFile

from db import ensure_session, get_recent_messages, init_db, save_message
from ingest import process_pdf_uploads
from rag import (
    MIN_SIMILARITY,
    OUTSIDE_MATERIAL_REPLY,
    RAGError,
    delete_document,
    generate_grounded_answer,
    list_documents,
    list_subjects,
    normalize_subject,
    retrieve_top_chunks,
)

load_dotenv()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="StudySathi API",
    description="Multilingual, voice-enabled AI study companion grounded in student PDFs.",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=8000)
    subject: str = Field(default="General", min_length=1, max_length=80)
    language: str = Field(default="English", min_length=1, max_length=40)


@app.exception_handler(RAGError)
async def rag_error_handler(_request: Request, exc: RAGError):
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
    history = get_recent_messages(session_id, limit=6)

    chunks, best_similarity = retrieve_top_chunks(clean_subject, message, top_k=5)
    if not chunks or best_similarity < MIN_SIMILARITY:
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

    return {"answer": answer, "sources": sources}
