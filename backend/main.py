from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile as StarletteUploadFile

from ingest import process_pdf_uploads
from rag import RAGError, delete_document, list_documents, list_subjects, normalize_subject

load_dotenv()

app = FastAPI(
    title="StudySathi API",
    description="Multilingual, voice-enabled AI study companion grounded in student PDFs.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
