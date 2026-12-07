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

_DEFAULT_DATA_DIR = (
    "/tmp/studysathi_data" if os.getenv("VERCEL") else os.path.dirname(__file__)
)
DATA_DIR = os.getenv("DATA_DIR", _DEFAULT_DATA_DIR)
CHROMA_DIR = os.getenv("CHROMA_DIR", os.path.join(DATA_DIR, "chroma_db"))
EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "models/text-embedding-004")
FALLBACK_EMBEDDING_MODEL = "models/gemini-embedding-001"
CHAT_MODEL = os.getenv("GEMINI_CHAT_MODEL", "gemini-1.5-flash")
FALLBACK_CHAT_MODELS = (
    "gemini-flash-latest",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
)
EMBED_BATCH_SIZE = 50
MIN_SIMILARITY = float(os.getenv("RAG_MIN_SIMILARITY", "0.32"))
OUTSIDE_MATERIAL_REPLY = (
    "This topic is outside your uploaded material. Please upload the relevant notes or textbook."
)

SYSTEM_PROMPT = (
    "You are StudySathi, a personal tutor for exam preparation. "
    "Answer ONLY using the provided context from the student's uploaded documents. "
    "If the answer is not in the context, reply: 'This topic is outside your uploaded material. "
    "Please upload the relevant notes or textbook.' Never invent formulas, definitions, or exam patterns. "
    "Format answers for exams: a short definition, bullet points, step-by-step derivation or working where relevant, "
    "then a 'Key Takeaways' section. Cite every claim as [Source: file_name, Page N]. "
    "Reply in the language requested by the student, but keep technical terms, formulas, and code syntax in standard English "
    "(for example Deadlock, Normalization, Time Complexity) so the student uses correct exam terminology. "
    "Questions may be in English, Hindi, Kannada, Marathi, Tamil, Telugu, or mixed styles like Hinglish; understand them all. "
    "For questions about previous-year papers, identify repeated questions and their marks when the context shows them."
)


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
                request_options={"retry": None, "timeout": 30},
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


def _needs_english_translation(query: str, language: str = "English") -> bool:
    """Detect non-ASCII scripts or non-English language selection for cross-lingual retrieval."""
    if any(ord(ch) > 127 for ch in query):
        return True
    clean_lang = (language or "English").strip().lower()
    return clean_lang not in ("", "english")


def _generate_with_fallback(prompt: str, system_instruction: str | None = None) -> str:
    """Call the configured Gemini chat model, falling back on retired (404) or overloaded (503) models."""
    _configure_gemini()
    candidates = [CHAT_MODEL, *[m for m in FALLBACK_CHAT_MODELS if m != CHAT_MODEL]]
    last_exc: Exception | None = None

    for model_name in candidates:
        try:
            kwargs: dict[str, Any] = {"model_name": model_name}
            if system_instruction:
                kwargs["system_instruction"] = system_instruction
            model = genai.GenerativeModel(**kwargs)
            response = model.generate_content(
                prompt,
                request_options={"retry": None, "timeout": 30},
            )
            text = (getattr(response, "text", None) or "").strip()
            if not text:
                raise RAGError(
                    "Gemini returned an empty response. Please rephrase your question and try again.",
                    status_code=502,
                )
            return text
        except RAGError:
            raise
        except Exception as exc:
            last_exc = exc
            err_msg = str(exc).lower()
            if "404" in err_msg or "not found" in err_msg or "not supported" in err_msg or "no longer available" in err_msg or "503" in err_msg or "serviceunavailable" in err_msg:
                continue
            raise _map_gemini_chat_error(exc) from exc

    raise _map_gemini_chat_error(last_exc or Exception("All Gemini chat models unavailable."))


def _translate_query_to_english(query: str) -> str | None:
    """Translate an Indic/Hinglish student question into English search keywords for vector retrieval."""
    try:
        prompt = (
            "Translate or rewrite this student study question into a concise English search query "
            "for finding relevant passages in English textbooks or notes. Keep technical terms in English. "
            "Return ONLY the English query text.\n\n"
            f"Question: {query.strip()[:600]}"
        )
        translated = _generate_with_fallback(prompt)
        if not translated or translated.lower() == query.strip().lower():
            return None
        return translated
    except Exception:
        return None


def _query_collection(collection: Any, query_text: str, n_results: int) -> list[dict[str, Any]]:
    query_vec = embed_query(query_text)
    res = collection.query(
        query_embeddings=[query_vec],
        n_results=n_results,
        include=["documents", "metadatas", "distances"],
    )
    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]

    hits: list[dict[str, Any]] = []
    for text, meta, dist in zip(docs, metas, dists):
        similarity = max(0.0, 1.0 - float(dist)) if dist is not None else 0.0
        hits.append(
            {
                "text": text,
                "file_name": (meta or {}).get("file_name", "Unknown"),
                "page_number": int((meta or {}).get("page_number", 1)),
                "similarity": similarity,
            }
        )
    return hits


def retrieve_top_chunks(
    subject: str,
    query: str,
    top_k: int = 5,
    language: str = "English",
) -> tuple[list[dict[str, Any]], float]:
    """Embed query (plus cross-lingual English translation when needed) and fetch top-k chunks."""
    clean_subject = normalize_subject(subject)
    collection = get_subject_collection(clean_subject, create=False)
    if collection is None or collection.count() == 0:
        return [], 0.0

    n_results = min(top_k, collection.count())
    queries = [query]
    if _needs_english_translation(query, language):
        translated = _translate_query_to_english(query)
        if translated:
            queries.append(translated)

    merged: dict[tuple[str, int, str], dict[str, Any]] = {}
    for q_text in queries:
        for hit in _query_collection(collection, q_text, n_results):
            key = (hit["file_name"], hit["page_number"], hit["text"])
            prev = merged.get(key)
            if prev is None or hit["similarity"] > prev["similarity"]:
                merged[key] = hit

    ranked = sorted(merged.values(), key=lambda c: c["similarity"], reverse=True)[:top_k]
    best_similarity = ranked[0]["similarity"] if ranked else 0.0
    return ranked, best_similarity


def _map_gemini_chat_error(exc: Exception) -> RAGError:
    err_msg = str(exc).lower()
    if "quota" in err_msg or "429" in err_msg or "rate" in err_msg or "resourceexhausted" in err_msg:
        return RAGError(
            "Gemini API rate limit reached. Please wait a few seconds and try again.",
            status_code=429,
        )
    if "api key" in err_msg or "401" in err_msg or "403" in err_msg or "permission" in err_msg:
        return RAGError(
            "Gemini API key is invalid or unauthorized. Check GEMINI_API_KEY in backend/.env.",
            status_code=401,
        )
    if "timeout" in err_msg or "deadline" in err_msg or "connection" in err_msg:
        return RAGError(
            "Could not reach Gemini API in time. Please check your network and retry.",
            status_code=504,
        )
    return RAGError(f"AI generation failed: {exc}", status_code=502)


def _deduplicate_sources(chunks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[tuple[str, int]] = set()
    sources: list[dict[str, Any]] = []
    for chunk in chunks:
        key = (chunk["file_name"], int(chunk["page_number"]))
        if key not in seen:
            seen.add(key)
            sources.append({"file": chunk["file_name"], "page": int(chunk["page_number"])})
    return sources


def generate_grounded_answer(
    message: str,
    chunks: list[dict[str, Any]],
    history: list[dict[str, Any]],
    language: str = "English",
) -> tuple[str, list[dict[str, Any]]]:
    """Generate a grounded exam-ready answer using Gemini 1.5 Flash."""
    _configure_gemini()

    context_blocks = [
        f"[Source: {c['file_name']}, Page {c['page_number']}]\n{c['text']}"
        for c in chunks
    ]
    context_text = "\n\n---\n\n".join(context_blocks)

    history_lines: list[str] = []
    for msg in history[-6:]:
        role_label = "Student" if msg["role"] == "user" else "StudySathi"
        history_lines.append(f"{role_label}: {msg['content']}")
    history_text = "\n".join(history_lines) if history_lines else "None"

    clean_language = (language or "English").strip() or "English"
    lang_instruction = (
        "Auto-detect the student's question language and reply in that same language"
        if clean_language.lower() == "auto-detect"
        else f"Reply in {clean_language}"
    )

    user_prompt = (
        f"Language instruction: {lang_instruction}. "
        "Keep technical terms, formulas, and code syntax in standard English.\n\n"
        f"Recent conversation (last 6 messages):\n{history_text}\n\n"
        f"Uploaded document context:\n{context_text}\n\n"
        f"Student question:\n{message}"
    )

    answer = _generate_with_fallback(user_prompt, system_instruction=SYSTEM_PROMPT)

    if OUTSIDE_MATERIAL_REPLY.lower() in answer.lower() and len(answer) < 180:
        return OUTSIDE_MATERIAL_REPLY, []

    return answer, _deduplicate_sources(chunks)


def _fallback_title(question: str) -> str:
    words = re.sub(r"\s+", " ", (question or "").strip()).split()
    return " ".join(words[:6]) or "New Chat"


def generate_session_title(question: str) -> str:
    """Auto-generate a concise title (max 6 words) from the first question using Gemini."""
    fallback = _fallback_title(question)
    try:
        prompt = (
            "Summarize this student study question into a short chat title of at most 6 words. "
            "Return ONLY the title text, with no quotes, numbering, or trailing punctuation.\n\n"
            f"Question: {question.strip()[:500]}"
        )
        raw = _generate_with_fallback(prompt)
        cleaned = re.sub(r'^["\'\s#*`-]+|["\'\s.!?:;]+$', "", raw)
        words = cleaned.split()[:6]
        return " ".join(words) if words else fallback
    except Exception:
        return fallback
