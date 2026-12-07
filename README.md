# StudySathi

Multilingual, voice-enabled AI study companion for students that answers **only** from uploaded PDFs (textbooks, notes, lab manuals, previous-year question papers) with page citations.

## Project Structure

```text
studysathi/
  backend/
    main.py
    requirements.txt
    .env.example
  frontend/
    src/
      components/
      hooks/
      api.js
  README.md
```

## Setup & Run (Phase 1)

### 1. Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your API keys:

```bash
cp backend/.env.example backend/.env
```

### 2. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Backend runs at `http://localhost:8000` (`GET /health`).

### 3. Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.
