import json
import os
import sqlite3
from typing import Any

DB_PATH = os.path.join(os.path.dirname(__file__), "studysathi.db")


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys enabled and dict-like rows."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    """Create sessions and messages tables if they do not exist."""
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

    messages: list[dict[str, Any]] = []
    for row in reversed(rows):
        parsed_sources = []
        if row["sources"]:
            try:
                parsed_sources = json.loads(row["sources"])
            except json.JSONDecodeError:
                parsed_sources = []
        messages.append(
            {
                "id": row["id"],
                "role": row["role"],
                "content": row["content"],
                "sources": parsed_sources,
                "timestamp": row["timestamp"],
            }
        )
    return messages
