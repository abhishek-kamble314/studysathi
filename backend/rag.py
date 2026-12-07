import hashlib
import os
import re
from typing import Any

import chromadb
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

try:
    # Ensure Python TLS trusts OS root certificates (e.g. Windows cert store).
    import truststore

    truststore.inject_into_ssl()
except ImportError:
    pass

CHROMA_DIR = os.path.join(os.path.dirname(__file__), "chroma_db")
EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "models/text-embedding-004")
FALLBACK_EMBEDDING_MODEL = "models/gemini-embedding-001"
EMBED_BATCH_SIZE = 50


class RAGError(Exception):
    """Domain error for embedding or vector store failures."""

    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


_chroma_client: Any = None


def get_chroma_client() -> Any:
    """Return a singleton persistent ChromaDB client."""
    global _chroma_client
    if _chroma_client is None:
        os.makedirs(CHROMA_DIR, exist_ok=True)
        _chroma_client = chromadb.PersistentClient(path=CHROMA_DIR)
    return _chroma_client


def normalize_subject(subject: str) -> str:
    """Clean and validate a subject display name."""
    cleaned = re.sub(r"\s+", " ", (subject or "").strip())
    if not cleaned:
        raise RAGError("Subject name is required.", status_code=400)
    if len(cleaned) > 80:
        raise RAGError("Subject name must be 80 characters or fewer.", status_code=400)
    return cleaned


def subject_to_collection_name(subject: str) -> str:
    """Map an arbitrary subject string to a valid ChromaDB collection name (3-63 chars)."""
    clean = normalize_subject(subject)
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", clean.lower()).strip("_-")
    if not slug:
        slug = "subject"
    digest = hashlib.sha1(clean.lower().encode("utf-8")).hexdigest()[:10]
    prefix = slug[:36].strip("_-") or "sub"
    return f"ss_{prefix}_{digest}"


def get_subject_collection(subject: str, create: bool = True):
    """Get (or create) the ChromaDB collection dedicated to a subject."""
    clean = normalize_subject(subject)
    col_name = subject_to_collection_name(clean)
    client = get_chroma_client()
    if create:
        return client.get_or_create_collection(
            name=col_name,
            metadata={"subject": clean, "hnsw:space": "cosine"},
        )
    try:
        return client.get_collection(name=col_name)
    except Exception:
        return None


def _configure_gemini() -> None:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key or api_key == "your_gemini_api_key_here":
        raise RAGError(
            "GEMINI_API_KEY is not configured. Add a valid key to backend/.env.",
            status_code=503,
        )
    # Use REST transport so requests/truststore handles system TLS cleanly on Windows.
    genai.configure(api_key=api_key, transport="rest")


def _embed_batch(texts: list[str], task_type: str) -> list[list[float]]:
    """Embed a batch of strings with Gemini, falling back if a model alias is unavailable."""
    _configure_gemini()
    models_to_try = [EMBEDDING_MODEL]
    if FALLBACK_EMBEDDING_MODEL not in models_to_try:
        models_to_try.append(FALLBACK_EMBEDDING_MODEL)

    last_error: Exception | None = None
    for model_name in models_to_try:
        try:
            result = genai.embed_content(
                model=model_name,
                content=texts,
                task_type=task_type,
            )
            embeddings = result.get("embedding")
            if embeddings is None:
                raise RAGError("Gemini returned no embeddings.", status_code=502)
            # Single string input returns 1D list; batch returns list of lists.
            if embeddings and isinstance(embeddings[0], (int, float)):
                return [embeddings]
            return embeddings
        except RAGError:
            raise
        except Exception as exc:
            last_error = exc
            err_msg = str(exc).lower()
            if "quota" in err_msg or "429" in err_msg or "rate" in err_msg:
                raise RAGError(
                    "Gemini API rate limit reached while generating embeddings. Please try again shortly.",
                    status_code=429,
                ) from exc
            if "api key" in err_msg or "401" in err_msg or "403" in err_msg or "permission" in err_msg:
                raise RAGError(
                    "Gemini API key was rejected. Check GEMINI_API_KEY in backend/.env.",
                    status_code=401,
                ) from exc
            if "not found" in err_msg or "404" in err_msg or "not supported" in err_msg:
                continue
            raise RAGError(f"Embedding request failed: {exc}", status_code=502) from exc

    raise RAGError(f"No supported Gemini embedding model worked: {last_error}", status_code=502)


def embed_documents(texts: list[str]) -> list[list[float]]:
    """Generate multilingual embeddings for document chunks."""
    if not texts:
        return []
    vectors: list[list[float]] = []
    for i in range(0, len(texts), EMBED_BATCH_SIZE):
        batch = texts[i : i + EMBED_BATCH_SIZE]
        vectors.extend(_embed_batch(batch, task_type="retrieval_document"))
    return vectors


def embed_query(text: str) -> list[float]:
    """Generate a multilingual embedding for a search query."""
    vectors = _embed_batch([text], task_type="retrieval_query")
    return vectors[0]


def upsert_file_chunks(subject: str, file_name: str, chunks: list[dict[str, Any]]) -> int:
    """Replace any previous chunks for file_name and store new embedded chunks."""
    if not chunks:
        return 0

    clean_subject = normalize_subject(subject)
    texts = [c["text"] for c in chunks]
    embeddings = embed_documents(texts)

    collection = get_subject_collection(clean_subject, create=True)
    # Remove prior chunks for the same filename so re-uploads stay clean.
    existing = collection.get(where={"file_name": file_name}, include=[])
    existing_ids = existing.get("ids") or []
    if existing_ids:
        collection.delete(ids=existing_ids)

    ids = [
        f"{hashlib.sha1(file_name.encode('utf-8')).hexdigest()[:12]}_p{c['page_number']}_c{idx}"
        for idx, c in enumerate(chunks)
    ]
    metadatas = [
        {
            "subject": clean_subject,
            "file_name": file_name,
            "page_number": int(c["page_number"]),
        }
        for c in chunks
    ]

    collection.add(
        ids=ids,
        documents=texts,
        embeddings=embeddings,
        metadatas=metadatas,
    )
    return len(chunks)


def list_documents(subject: str) -> list[dict[str, Any]]:
    """List unique indexed files for a subject with chunk and page counts."""
    collection = get_subject_collection(subject, create=False)
    if collection is None:
        return []

    data = collection.get(include=["metadatas"])
    metadatas = data.get("metadatas") or []

    by_file: dict[str, dict[str, Any]] = {}
    for meta in metadatas:
        if not meta:
            continue
        fname = meta.get("file_name")
        if not fname:
            continue
        entry = by_file.setdefault(
            fname,
            {"file_name": fname, "subject": meta.get("subject", subject), "chunks_count": 0, "pages": set()},
        )
        entry["chunks_count"] += 1
        if meta.get("page_number") is not None:
            entry["pages"].add(int(meta["page_number"]))

    results = []
    for entry in sorted(by_file.values(), key=lambda x: x["file_name"].lower()):
        results.append(
            {
                "file_name": entry["file_name"],
                "subject": entry["subject"],
                "chunks_count": entry["chunks_count"],
                "pages_count": len(entry["pages"]),
            }
        )
    return results


def delete_document(subject: str, file_name: str) -> int:
    """Remove all chunks for file_name from the subject collection."""
    clean_file = (file_name or "").strip()
    if not clean_file:
        raise RAGError("file_name is required.", status_code=400)

    collection = get_subject_collection(subject, create=False)
    if collection is None:
        raise RAGError(f"No documents found for subject '{subject}'.", status_code=404)

    existing = collection.get(where={"file_name": clean_file}, include=[])
    matched_ids = existing.get("ids") or []
    if not matched_ids:
        raise RAGError(
            f"Document '{clean_file}' was not found in subject '{subject}'.",
            status_code=404,
        )

    collection.delete(ids=matched_ids)
    return len(matched_ids)


def list_subjects() -> list[str]:
    """Return all persisted subjects sorted alphabetically, always ensuring 'General' is available."""
    client = get_chroma_client()
    subjects = {"General"}
    for col in client.list_collections():
        if isinstance(col, str):
            col_obj = client.get_collection(name=col)
            meta = getattr(col_obj, "metadata", None) or {}
        else:
            meta = getattr(col, "metadata", None) or {}
        sub = meta.get("subject")
        if sub:
            subjects.add(sub)
    return sorted(subjects, key=lambda s: (s != "General", s.lower()))
