import json
import os
import sqlite3
import uuid
from typing import Any

_DEFAULT_DATA_DIR = (
    "/tmp/studysathi_data" if os.getenv("VERCEL") else os.path.dirname(__file__)
)
DATA_DIR = os.getenv("DATA_DIR", _DEFAULT_DATA_DIR)
DB_PATH = os.getenv("SQLITE_DB_PATH", os.path.join(DATA_DIR, "studysathi.db"))


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys enabled and dict-like rows."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    """Create sessions and messages tables if they do not exist."""
    db_dir = os.path.dirname(DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    with get_connection() as conn:
        conn.executescript(
            """
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                subject TEXT DEFAULT 'General',
                language TEXT DEFAULT 'English',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                role TEXT CHECK(role IN ('user', 'assistant')) NOT NULL,
                content TEXT NOT NULL,
                sources TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
            );
            """
        )


def create_session(
    session_id: str | None = None,
    title: str = "New Chat",
    subject: str = "General",
    language: str = "English",
) -> dict[str, Any]:
    """Create a new study session and return its record."""
    sid = (session_id or "").strip() or str(uuid.uuid4())
    clean_title = (title or "New Chat").strip()[:120] or "New Chat"
    clean_subject = (subject or "General").strip() or "General"
    clean_language = (language or "English").strip() or "English"

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO sessions (id, title, subject, language)
            VALUES (?, ?, ?, ?)
            """,
            (sid, clean_title, clean_subject, clean_language),
        )
        row = conn.execute(
            "SELECT id, title, subject, language, created_at FROM sessions WHERE id = ?",
            (sid,),
        ).fetchone()
    return dict(row)


def ensure_session(
    session_id: str,
    subject: str = "General",
    language: str = "English",
    title: str = "New Chat",
) -> None:
    """Create the session row if it doesn't exist yet."""
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR IGNORE INTO sessions (id, title, subject, language)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, title, subject, language),
        )


def get_session(session_id: str) -> dict[str, Any] | None:
    """Fetch a single session row by id, or None if not found."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT id, title, subject, language, created_at FROM sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
    return dict(row) if row else None


def list_sessions() -> list[dict[str, Any]]:
    """Return all sessions sorted newest first."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT s.id, s.title, s.subject, s.language, s.created_at,
                   COUNT(m.id) AS message_count
            FROM sessions s
            LEFT JOIN messages m ON m.session_id = s.id
            GROUP BY s.id
            ORDER BY s.created_at DESC, s.rowid DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


def update_session_title(session_id: str, title: str) -> None:
    """Update the display title of a session."""
    with get_connection() as conn:
        conn.execute(
            "UPDATE sessions SET title = ? WHERE id = ?",
            (title, session_id),
        )


def update_session_meta(
    session_id: str,
    subject: str | None = None,
    language: str | None = None,
) -> None:
    """Update subject and/or language on an existing session."""
    updates: list[str] = []
    params: list[Any] = []
    if subject is not None:
        updates.append("subject = ?")
        params.append(subject)
    if language is not None:
        updates.append("language = ?")
        params.append(language)
    if not updates:
        return
    params.append(session_id)
    with get_connection() as conn:
        conn.execute(
            f"UPDATE sessions SET {', '.join(updates)} WHERE id = ?",
            params,
        )


def _parse_sources(raw_sources: str | None) -> list[dict[str, Any]]:
    if not raw_sources:
        return []
    try:
        parsed = json.loads(raw_sources)
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def get_session_with_messages(session_id: str) -> dict[str, Any] | None:
    """Return a session and its full chronological message thread, or None if missing."""
    session = get_session(session_id)
    if session is None:
        return None

    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, role, content, sources, timestamp
            FROM messages
            WHERE session_id = ?
            ORDER BY id ASC
            """,
            (session_id,),
        ).fetchall()

    messages = [
        {
            "id": row["id"],
            "role": row["role"],
            "content": row["content"],
            "sources": _parse_sources(row["sources"]),
            "timestamp": row["timestamp"],
        }
        for row in rows
    ]
    session["messages"] = messages
    return session


def count_session_messages(session_id: str) -> int:
    """Return the number of messages stored for a session."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ?",
            (session_id,),
        ).fetchone()
    return int(row["cnt"]) if row else 0


def clear_session_messages(session_id: str) -> int:
    """Delete all messages for a session while keeping the session record."""
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM messages WHERE session_id = ?",
            (session_id,),
        )
        return int(cur.rowcount)


def save_message(
    session_id: str,
    role: str,
    content: str,
    sources: list[dict[str, Any]] | None = None,
) -> int:
    """Persist a user or assistant message and return its row id."""
    serialized_sources = json.dumps(sources) if sources else None
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO messages (session_id, role, content, sources)
            VALUES (?, ?, ?, ?)
            """,
            (session_id, role, content, serialized_sources),
        )
        return int(cur.lastrowid)


def get_recent_messages(session_id: str, limit: int = 6) -> list[dict[str, Any]]:
    """Return the most recent messages for a session in chronological order."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, role, content, sources, timestamp
            FROM messages
            WHERE session_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (session_id, limit),
        ).fetchall()

    return [
        {
            "id": row["id"],
            "role": row["role"],
            "content": row["content"],
            "sources": _parse_sources(row["sources"]),
            "timestamp": row["timestamp"],
        }
        for row in reversed(rows)
    ]
