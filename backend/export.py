import io
import re
from datetime import datetime, timezone
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, Preformatted, SimpleDocTemplate, Spacer


def _format_date(raw_ts: str | None) -> str:
    if not raw_ts:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return raw_ts.replace("T", " ").rstrip("Z")


def _slugify_filename(title: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", (title or "studysathi").lower()).strip("-")
    return slug[:48] or "studysathi-notes"


def _group_qa_blocks(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Pair sequential user/assistant messages into Q&A blocks for clean export."""
    blocks: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None

    for msg in messages:
        role = msg.get("role")
        if role == "user":
            if current is not None:
                blocks.append(current)
            current = {"question": msg.get("content", ""), "answer": "", "sources": []}
        elif role == "assistant":
            if current is None:
                current = {"question": "(Continued)", "answer": "", "sources": []}
            current["answer"] = (
                f"{current['answer']}\n\n{msg.get('content', '')}".strip()
                if current["answer"]
                else msg.get("content", "")
            )
            if msg.get("sources"):
                current["sources"].extend(msg["sources"])
            blocks.append(current)
            current = None

    if current is not None:
        blocks.append(current)
    return blocks


def _format_sources_line(sources: list[dict[str, Any]]) -> str:
    if not sources:
        return ""
    seen: set[tuple[str, int]] = set()
    parts: list[str] = []
    for src in sources:
        file_name = src.get("file", "Document")
        page = int(src.get("page", 1))
        key = (file_name, page)
        if key not in seen:
            seen.add(key)
            parts.append(f"{file_name} (Page {page})")
    return ", ".join(parts)


def export_markdown(session: dict[str, Any]) -> tuple[bytes, str, str]:
    """Export session thread as Markdown with Q&A headings and preserved code blocks."""
    title = session.get("title") or "StudySathi Session"
    subject = session.get("subject") or "General"
    date_str = _format_date(session.get("created_at"))
    blocks = _group_qa_blocks(session.get("messages") or [])

    lines = [
        f"# {title}",
        "",
        f"- **Subject:** {subject}",
        f"- **Date:** {date_str}",
        "",
        "---",
        "",
    ]

    if not blocks:
        lines.append("_No messages in this study session yet._")
    else:
        for idx, block in enumerate(blocks, start=1):
            lines.append(f"## Q{idx}: {block['question']}")
            lines.append("")
            if block["answer"]:
                lines.append("### Answer")
                lines.append("")
                lines.append(block["answer"])
                lines.append("")
            sources_str = _format_sources_line(block["sources"])
            if sources_str:
                lines.append(f"**Sources:** {sources_str}")
                lines.append("")
            lines.append("---")
            lines.append("")

    filename = f"{_slugify_filename(title)}.md"
    return "\n".join(lines).encode("utf-8"), "text/markdown; charset=utf-8", filename


def export_text(session: dict[str, Any]) -> tuple[bytes, str, str]:
    """Export session thread as compact plain text."""
    title = session.get("title") or "StudySathi Session"
    subject = session.get("subject") or "General"
    date_str = _format_date(session.get("created_at"))
    blocks = _group_qa_blocks(session.get("messages") or [])

    lines = [
        f"{title} | Subject: {subject} | Date: {date_str}",
        "=" * 60,
    ]

    if not blocks:
        lines.append("No messages in this session.")
    else:
        for idx, block in enumerate(blocks, start=1):
            lines.append(f"\nQ{idx}: {block['question']}")
            if block["answer"]:
                lines.append(f"A{idx}: {block['answer']}")
            sources_str = _format_sources_line(block["sources"])
            if sources_str:
                lines.append(f"Sources: {sources_str}")

    filename = f"{_slugify_filename(title)}.txt"
    return "\n".join(lines).encode("utf-8"), "text/plain; charset=utf-8", filename


# Splits text into normal prose vs fenced code blocks (```...```) or display math ($$...$$)
_BLOCK_SPLIT_RE = re.compile(r"(```[\s\S]*?```|\$\$[\s\S]*?\$\$)", re.MULTILINE)
_INLINE_MONO_RE = re.compile(r"(`[^`\n]+`|\$[^$\n]+\$)")


def _render_inline_markup(text: str, mono_font: str = "Courier") -> str:
    """Escape XML and style inline `code` and $formula$ spans in monospace."""
    parts: list[str] = []
    last = 0
    for match in _INLINE_MONO_RE.finditer(text):
        if match.start() > last:
            parts.append(_format_bold_italics(escape(text[last : match.start()])))
        token = match.group(0)
        inner = token[1:-1]
        parts.append(f'<font name="{mono_font}">{escape(inner)}</font>')
        last = match.end()
    if last < len(text):
        parts.append(_format_bold_italics(escape(text[last:])))
    return "".join(parts)


def _format_bold_italics(escaped_text: str) -> str:
    # Convert simple markdown **bold** to ReportLab <b>bold</b> safely on already-escaped text.
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escaped_text)


def _draw_page_footer(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(colors.HexColor("#64748b"))
    page_num = canvas.getPageNumber()
    canvas.drawRightString(
        doc.pagesize[0] - doc.rightMargin,
        0.45 * inch,
        f"StudySathi · Page {page_num}",
    )
    canvas.restoreState()


def export_pdf(session: dict[str, Any]) -> tuple[bytes, str, str]:
    """Export session thread as a formatted PDF using ReportLab."""
    title = session.get("title") or "StudySathi Session"
    subject = session.get("subject") or "General"
    date_str = _format_date(session.get("created_at"))
    blocks = _group_qa_blocks(session.get("messages") or [])

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=0.7 * inch,
        rightMargin=0.7 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.8 * inch,
        title=title,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SS_Title",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "SS_Meta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#475569"),
        spaceAfter=14,
    )
    question_style = ParagraphStyle(
        "SS_Question",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#312e81"),
        backColor=colors.HexColor("#eef2ff"),
        borderPadding=(6, 8, 6, 8),
        spaceBefore=8,
        spaceAfter=8,
    )
    body_style = ParagraphStyle(
        "SS_Body",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=6,
    )
    mono_block_style = ParagraphStyle(
        "SS_Mono",
        parent=styles["Code"],
        fontName="Courier",
        fontSize=8.5,
        leading=11.5,
        textColor=colors.HexColor("#0f172a"),
        backColor=colors.HexColor("#f1f5f9"),
        leftIndent=8,
        rightIndent=8,
        borderPadding=6,
        spaceBefore=4,
        spaceAfter=8,
    )
    source_style = ParagraphStyle(
        "SS_Source",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#475569"),
        spaceBefore=2,
        spaceAfter=12,
    )

    story: list[Any] = [
        Paragraph(escape(title), title_style),
        Paragraph(f"Subject: <b>{escape(subject)}</b> &nbsp;|&nbsp; Date: {escape(date_str)}", meta_style),
    ]

    if not blocks:
        story.append(Paragraph("No messages in this session yet.", body_style))
    else:
        for idx, block in enumerate(blocks, start=1):
            story.append(Paragraph(f"Q{idx}: {escape(block['question'])}", question_style))

            answer_text = block["answer"] or ""
            for segment in _BLOCK_SPLIT_RE.split(answer_text):
                if not segment or not segment.strip():
                    continue
                stripped = segment.strip()
                if stripped.startswith("```") and stripped.endswith("```"):
                    inner_lines = stripped[3:-3].splitlines()
                    if inner_lines and re.match(r"^[a-zA-Z0-9_+-]+$", inner_lines[0].strip()):
                        inner_lines = inner_lines[1:]
                    code_body = "\n".join(inner_lines)
                    story.append(Preformatted(code_body, mono_block_style))
                elif stripped.startswith("$$") and stripped.endswith("$$"):
                    formula_body = stripped[2:-2].strip()
                    story.append(Preformatted(formula_body, mono_block_style))
                else:
                    for line in segment.splitlines():
                        line_stripped = line.strip()
                        if not line_stripped:
                            continue
                        clean_heading = re.sub(r"^#{1,6}\s*", "", line_stripped)
                        if line_stripped.startswith("#"):
                            story.append(Paragraph(f"<b>{_render_inline_markup(clean_heading)}</b>", body_style))
                        else:
                            story.append(Paragraph(_render_inline_markup(line_stripped), body_style))

            sources_str = _format_sources_line(block["sources"])
            if sources_str:
                story.append(Paragraph(f"Sources: {escape(sources_str)}", source_style))
            else:
                story.append(Spacer(1, 6))

    doc.build(story, onFirstPage=_draw_page_footer, onLaterPages=_draw_page_footer)
    filename = f"{_slugify_filename(title)}.pdf"
    return buffer.getvalue(), "application/pdf", filename
