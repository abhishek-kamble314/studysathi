"""End-to-end verification script for StudySathi.

Uploads a sample Operating Systems PDF, asks one in-syllabus question
(verifying grounded answer and page citations) and one out-of-syllabus
question (verifying the guardrail message and empty sources).

Usage:
  python test_e2e.py          # Uses live GEMINI_API_KEY from .env if set, else mocked mode
  python test_e2e.py --mock   # Always run offline with mocked Gemini calls
  python test_e2e.py --live   # Require live GEMINI_API_KEY against http://localhost:8000
"""

import argparse
import os
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import fitz
import httpx
from dotenv import load_dotenv

load_dotenv()

GUARDRAIL_MESSAGE = (
    "This topic is outside your uploaded material. Please upload the relevant notes or textbook."
)
TEST_SUBJECT = "E2E_OS_Test"
TEST_PDF_NAME = "sample_os_notes.pdf"


def build_sample_pdf() -> bytes:
    """Create a 2-page sample Operating Systems PDF with PyMuPDF."""
    doc = fitz.open()

    p1 = doc.new_page()
    p1.insert_textbox(
        fitz.Rect(50, 50, 550, 780),
        (
            "Operating Systems - Unit 3: Deadlock Avoidance\n\n"
            "Banker's Algorithm is a resource allocation and deadlock avoidance algorithm "
            "developed by Edsger Dijkstra. It tests for safety by simulating allocation of "
            "predetermined maximum possible amounts of all resources, and then makes an "
            "s-state check to test for possible deadlock conditions before deciding whether "
            "allocation should be allowed to continue.\n\n"
            "A system is in a safe state if there exists a safe sequence <P1, P2, ..., Pn> "
            "such that for each Pi, the resources that Pi can still request can be satisfied "
            "by currently available resources plus resources held by all Pj with j < i.\n"
            "Time Complexity: O(m * n^2), where n is the number of processes and m is resource types."
        ),
        fontsize=11,
    )

    p2 = doc.new_page()
    p2.insert_textbox(
        fitz.Rect(50, 50, 550, 780),
        (
            "Operating Systems - Unit 4: Virtual Memory\n\n"
            "Demand paging loads pages into memory only when a page fault occurs. "
            "Belady's Anomaly occurs in FIFO page replacement when increasing the number "
            "of page frames increases the number of page faults."
        ),
        fontsize=11,
    )

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def run_e2e_checks(client, cleanup_subject: str = TEST_SUBJECT) -> None:
    sample_pdf = build_sample_pdf()

    # 1. Upload sample PDF
    up_resp = client.post(
        "/api/documents/upload",
        data={"subject": cleanup_subject},
        files=[("files[]", (TEST_PDF_NAME, sample_pdf, "application/pdf"))],
    )
    assert up_resp.status_code == 200, f"Upload failed: {up_resp.status_code} {up_resp.text}"
    up_data = up_resp.json()
    assert up_data["files_processed"] == 1, up_data
    assert up_data["pages_total"] == 2, up_data
    assert up_data["chunks_indexed"] >= 2, up_data
    print(f"[1/4] Uploaded {TEST_PDF_NAME}: {up_data}")

    # 2. Create session
    sess_resp = client.post(
        "/api/sessions",
        json={"subject": cleanup_subject, "language": "English"},
    )
    assert sess_resp.status_code in (200, 201), sess_resp.text
    session_id = sess_resp.json()["id"]

    # 3. Ask in-syllabus question -> expect grounded answer + citation
    in_resp = client.post(
        "/api/chat",
        json={
            "session_id": session_id,
            "message": "Explain Banker's Algorithm and when a system is in a safe state.",
            "subject": cleanup_subject,
            "language": "English",
        },
    )
    assert in_resp.status_code == 200, f"In-syllabus chat failed: {in_resp.status_code} {in_resp.text}"
    in_data = in_resp.json()
    assert GUARDRAIL_MESSAGE not in in_data["answer"], f"Unexpected guardrail on valid query: {in_data}"
    assert len(in_data["sources"]) >= 1, f"Expected page citations, got: {in_data}"
    assert any(
        s["file"] == TEST_PDF_NAME and s["page"] == 1 for s in in_data["sources"]
    ), f"Expected citation from {TEST_PDF_NAME} Page 1, got: {in_data['sources']}"
    print(f"[2/4] In-syllabus answer received with sources: {in_data['sources']}")

    # 4. Ask out-of-syllabus question -> expect guardrail message + empty sources
    out_resp = client.post(
        "/api/chat",
        json={
            "session_id": session_id,
            "message": "What is the recipe for chocolate chip cookies?",
            "subject": cleanup_subject,
            "language": "English",
        },
    )
    assert out_resp.status_code == 200, f"Out-of-syllabus chat failed: {out_resp.status_code} {out_resp.text}"
    out_data = out_resp.json()
    assert out_data["answer"] == GUARDRAIL_MESSAGE, f"Guardrail mismatch: {out_data}"
    assert out_data["sources"] == [], f"Expected empty sources for guardrail: {out_data}"
    print("[3/4] Out-of-syllabus guardrail verified cleanly.")

    # 5. Cleanup test document
    del_resp = client.delete(
        "/api/documents",
        params={"subject": cleanup_subject, "file_name": TEST_PDF_NAME},
    )
    assert del_resp.status_code == 200, del_resp.text
    print("[4/4] Cleaned up test document.")


def main() -> int:
    parser = argparse.ArgumentParser(description="StudySathi end-to-end RAG verification.")
    parser.add_argument("--mock", action="store_true", help="Force offline mocked Gemini mode.")
    parser.add_argument("--live", action="store_true", help="Run against live server at --base-url.")
    parser.add_argument("--base-url", default="http://localhost:8000", help="Backend URL for --live.")
    args = parser.parse_args()

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    has_real_key = bool(api_key and api_key != "your_gemini_api_key_here")

    if args.live:
        if not has_real_key:
            print("ERROR: --live requires a valid GEMINI_API_KEY in backend/.env.", file=sys.stderr)
            return 1
        with httpx.Client(base_url=args.base_url, timeout=60.0) as client:
            run_e2e_checks(client)
        print("E2E LIVE TEST PASSED!")
        return 0

    from fastapi.testclient import TestClient
    import db
    import rag
    from main import app

    if not args.mock and has_real_key:
        with TestClient(app) as client:
            run_e2e_checks(client)
        print("E2E IN-PROCESS LIVE TEST PASSED!")
        return 0

    # Isolated offline mocked mode (uses temp DB & ChromaDB so workspace data is untouched)
    tmp_dir = tempfile.mkdtemp(prefix="studysathi_e2e_")
    rag.CHROMA_DIR = os.path.join(tmp_dir, "chroma")
    rag._chroma_client = None
    db.DB_PATH = os.path.join(tmp_dir, "studysathi.db")
    db.init_db()
    os.environ["GEMINI_API_KEY"] = "mock-key-for-e2e"

    def fake_embed_docs(texts):
        vectors = []
        for t in texts:
            if "Banker" in t or "Deadlock" in t:
                vectors.append([1.0, 0.0, 0.0, 0.0])
            else:
                vectors.append([0.0, 1.0, 0.0, 0.0])
        return vectors

    def fake_embed_query(text):
        if "Banker" in text or "safe state" in text:
            return [0.99, 0.01, 0.0, 0.0]
        return [0.0, 0.0, 1.0, 0.0]  # Orthogonal -> triggers similarity guardrail

    mock_model = MagicMock()
    mock_model.generate_content.side_effect = [
        SimpleNamespace(
            text=(
                "### Banker's Algorithm\n"
                "Banker's Algorithm is a deadlock avoidance algorithm [Source: sample_os_notes.pdf, Page 1].\n\n"
                "- Checks safe sequence `<P1, P2, ..., Pn>` [Source: sample_os_notes.pdf, Page 1].\n\n"
                "### Key Takeaways\n"
                "- Safe state guarantees no deadlock [Source: sample_os_notes.pdf, Page 1]."
            )
        ),
        SimpleNamespace(text="Banker's Algorithm Safe State"),
    ]

    with patch("rag.embed_documents", side_effect=fake_embed_docs), patch(
        "rag.embed_query", side_effect=fake_embed_query
    ), patch("rag.genai.GenerativeModel", return_value=mock_model):
        with TestClient(app) as client:
            run_e2e_checks(client)

    print("E2E MOCKED TEST PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
