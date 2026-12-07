# StudySathi

**StudySathi** is a multilingual, voice-enabled AI study companion for students. It answers **strictly** from the student's own uploaded PDFs (textbooks, lecture notes, lab manuals, and previous-year question papers) and cites exact file names and page numbers.

## Features

- **Grounded RAG with Page Citations:** Page-by-page PyMuPDF extraction (~800-char chunks, 150-char overlap, never crossing page boundaries), Gemini multilingual embeddings, and persistent per-subject ChromaDB collections. Out-of-syllabus queries trigger a strict guardrail response.
- **Exam-Focused Answers:** Formatted with definitions, bullet points, step-by-step working, `Key Takeaways`, `[Source: file_name, Page N]` chips, KaTeX math rendering, and syntax-highlighted code blocks with copy buttons.
- **Multilingual & Cross-Lingual Support:** Ask in **English, Hindi, Kannada, Marathi, Tamil, Telugu, Hinglish**, or **Auto-detect**—even when your PDFs are in English—and export Indic scripts cleanly with bundled Noto Sans fonts.
- **Voice Input & Output:** Push-to-talk speech-to-text powered by Groq Whisper (`whisper-large-v3`) with automatic Web Speech API fallback, plus per-message `speechSynthesis` **Listen** playback (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`, `ta-IN`, `te-IN`).
- **Persistent Sessions & Export:** SQLite-backed chat history with LLM-generated titles, clear-chat confirmation, and exports to **Markdown (`.md`)**, **Plain Text (`.txt`)**, and **PDF (`.pdf`)** via ReportLab.
- **Responsive Light & Dark UI:** Mobile drawer sidebar, drag-and-drop PDF uploader with progress bar, and light/dark mode support.

## Project Structure

```text
studysathi/
  backend/
    main.py
    db.py
    rag.py
    ingest.py
    voice.py
    export.py
    test_e2e.py
    fonts/
    requirements.txt
    .env.example
  frontend/
    src/
      components/
      hooks/
      api.js
  README.md
```

## Setup & Installation

### 1. Configure API Keys

Copy `backend/.env.example` to `backend/.env` and add your API keys:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
```

- **Gemini API Key:** Required for embeddings and `gemini-1.5-flash` grounded answers ([Google AI Studio](https://aistudio.google.com/)).
- **Groq API Key:** Required for `whisper-large-v3` voice transcription ([Groq Console](https://console.groq.com/)). If omitted, voice input falls back to the browser Web Speech API.

### 2. Run the Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

One-command run (after initial install):

```bash
cd backend && uvicorn main:app --reload
```

Backend runs at `http://localhost:8000`.

### 3. Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

One-command run (after initial install):

```bash
cd frontend && npm run dev
```

Frontend runs at `http://localhost:5173`.

## Usage Guide

1. **Choose or create a Subject** from the header dropdown (e.g., `OS`, `DBMS`, or `+ New subject`).
2. **Upload PDFs** using the **PDFs** button (drag-and-drop or browse; max 20 MB per PDF; scanned image-only PDFs show a warning).
3. **Select a Language** (`English`, `Hindi`, `Kannada`, `Marathi`, `Tamil`, `Telugu`, or `Auto-detect`) in the header.
4. **Ask a Question** by typing, clicking an example prompt, or holding the **Mic** button to dictate and edit before sending.
5. **Review & Listen:** Inspect clickable `[file · Page N]` source chips, copy code blocks, or click **Listen** on any answer.
6. **Manage History & Export:** Switch threads in the sidebar, click **Clear Chat** to wipe messages, or use **Export** to download `.md`, `.txt`, or `.pdf`.

## End-to-End Test Script

Run the automated upload + in-syllabus citation + out-of-syllabus guardrail test:

```bash
cd backend
# Offline mocked run (no API key required):
python test_e2e.py --mock

# In-process live run (uses GEMINI_API_KEY from backend/.env):
python test_e2e.py

# Against a running backend server on http://localhost:8000:
python test_e2e.py --live
```
