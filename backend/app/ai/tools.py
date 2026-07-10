import re
from collections import Counter, defaultdict
from datetime import datetime, time, timedelta, timezone
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Thought, ThoughtType, User
from ..security import decrypt_text
from .schemas import ToolResult

ToolFn = Callable[[User, Session, dict], ToolResult]

MAX_TOOL_THOUGHTS = 40


def tool_descriptions() -> str:
    return "\n".join(
        f"- {name}: {description}" for name, (_, description) in TOOL_REGISTRY.items()
    )


def run_tool(name: str, user: User, db: Session, arguments: dict) -> ToolResult:
    entry = TOOL_REGISTRY.get(name)
    if entry is None:
        return ToolResult(name=name, content=f"Tool '{name}' is not available.")
    fn, _ = entry
    return fn(user, db, arguments)


def search_thoughts(user: User, db: Session, arguments: dict) -> ToolResult:
    query = str(arguments.get("query", "")).strip().lower()
    if not query:
        return ToolResult(name="search_thoughts", content="No search query was provided.")
    rows = _active_thoughts(user, db, limit=300)
    matches = [t for t in rows if query in decrypt_text(t.text_encrypted).lower()]
    return ToolResult(name="search_thoughts", content=_format_thoughts(matches[:MAX_TOOL_THOUGHTS]))


def get_recent_thoughts(user: User, db: Session, arguments: dict) -> ToolResult:
    limit = _safe_int(arguments.get("limit"), default=25, minimum=1, maximum=MAX_TOOL_THOUGHTS)
    rows = _active_thoughts(user, db, limit=limit)
    return ToolResult(name="get_recent_thoughts", content=_format_thoughts(rows))


def get_thoughts_by_timeframe(user: User, db: Session, arguments: dict) -> ToolResult:
    period = str(arguments.get("period", "last_7_days")).strip().lower()
    start, end, label = _timeframe(period)
    rows = db.scalars(
        select(Thought)
        .where(
            Thought.user_id == user.id,
            Thought.released_at.is_(None),
            Thought.created_at >= start,
            Thought.created_at < end,
        )
        .order_by(Thought.created_at.desc())
        .limit(MAX_TOOL_THOUGHTS)
    ).all()
    return ToolResult(
        name="get_thoughts_by_timeframe",
        content=f"Active thoughts from {label}:\n" + _format_thoughts(rows),
    )


def get_thoughts_by_area(user: User, db: Session, arguments: dict) -> ToolResult:
    area = str(arguments.get("area", "")).strip().lower()
    if not area:
        return ToolResult(name="get_thoughts_by_area", content="No life area was provided.")
    rows = db.scalars(
        select(Thought)
        .where(
            Thought.user_id == user.id,
            Thought.released_at.is_(None),
            Thought.life_area == area,
        )
        .order_by(Thought.created_at.desc())
        .limit(MAX_TOOL_THOUGHTS)
    ).all()
    return ToolResult(name="get_thoughts_by_area", content=_format_thoughts(rows))


def get_worries(user: User, db: Session, arguments: dict) -> ToolResult:
    rows = db.scalars(
        select(Thought)
        .where(
            Thought.user_id == user.id,
            Thought.released_at.is_(None),
            Thought.thought_type == ThoughtType.worry,
        )
        .order_by(Thought.created_at.desc())
        .limit(MAX_TOOL_THOUGHTS)
    ).all()
    return ToolResult(name="get_worries", content=_format_thoughts(rows))


def summarize_constellation(user: User, db: Session, arguments: dict) -> ToolResult:
    area = str(arguments.get("area", "")).strip().lower()
    rows = db.scalars(
        select(Thought)
        .where(
            Thought.user_id == user.id,
            Thought.released_at.is_(None),
            Thought.life_area == area,
        )
        .order_by(Thought.created_at.desc())
        .limit(MAX_TOOL_THOUGHTS)
    ).all()
    if not rows:
        return ToolResult(
            name="summarize_constellation",
            content=f"No active thoughts found for life area '{area}'.",
        )
    counts: dict[str, int] = {}
    for row in rows:
        counts[row.thought_type.value] = counts.get(row.thought_type.value, 0) + 1
    count_line = ", ".join(f"{kind}: {count}" for kind, count in sorted(counts.items()))
    return ToolResult(
        name="summarize_constellation",
        content=f"{len(rows)} recent thoughts in {area}. Type mix: {count_line}.\n"
        + _format_thoughts(rows),
    )


def find_recurring_themes(user: User, db: Session, arguments: dict) -> ToolResult:
    rows = _active_thoughts(user, db, limit=120)
    if len(rows) < 2:
        return ToolResult(
            name="find_recurring_themes",
            content="No recurring themes found: fewer than two active thoughts are available.",
        )

    entries = [
        {
            "thought": row,
            "text": decrypt_text(row.text_encrypted),
        }
        for row in rows
    ]
    lines = ["Recurring theme candidates with at least two source thoughts:"]
    found = False

    by_area: dict[str, list[dict]] = defaultdict(list)
    by_type: dict[str, list[dict]] = defaultdict(list)
    keyword_hits: dict[str, list[dict]] = defaultdict(list)

    for entry in entries:
        thought = entry["thought"]
        by_area[thought.life_area].append(entry)
        by_type[thought.thought_type.value].append(entry)
        for token in _keywords(entry["text"]):
            keyword_hits[token].append(entry)

    for area, group in sorted(by_area.items(), key=lambda item: len(item[1]), reverse=True):
        if len(group) < 2:
            continue
        found = True
        lines.append(f"\n- Life area '{area}' appears in {len(group)} thoughts:")
        lines.extend(_source_lines(group[:6]))

    for thought_type, group in sorted(by_type.items(), key=lambda item: len(item[1]), reverse=True):
        if len(group) < 2:
            continue
        found = True
        lines.append(f"\n- Thought type '{thought_type}' appears in {len(group)} thoughts:")
        lines.extend(_source_lines(group[:6]))

    for keyword, group in sorted(keyword_hits.items(), key=lambda item: len(item[1]), reverse=True):
        unique_ids = {entry["thought"].id for entry in group}
        if len(unique_ids) < 2:
            continue
        found = True
        lines.append(f"\n- Word/topic '{keyword}' appears in {len(unique_ids)} thoughts:")
        lines.extend(_source_lines(_unique_entries(group)[:6]))

    if not found:
        return ToolResult(
            name="find_recurring_themes",
            content=(
                "No recurring themes found: active thoughts do not yet show two or more "
                "clearly matching source thoughts. Single thoughts should not be described "
                "as recurring."
            ),
        )
    return ToolResult(name="find_recurring_themes", content="\n".join(lines))


TOOL_REGISTRY: dict[str, tuple[ToolFn, str]] = {
    "search_thoughts": (
        search_thoughts,
        "Find active thoughts whose text contains a specific query. Arguments: {query: string}.",
    ),
    "get_recent_thoughts": (
        get_recent_thoughts,
        "Get the user's newest active thoughts. Arguments: {limit?: number}.",
    ),
    "get_thoughts_by_timeframe": (
        get_thoughts_by_timeframe,
        "Get active thoughts from a specific timeframe. Arguments: {period: today|yesterday|this_week|last_week|last_7_days}.",
    ),
    "get_thoughts_by_area": (
        get_thoughts_by_area,
        "Get active thoughts in one life area. Arguments: {area: string}.",
    ),
    "get_worries": (
        get_worries,
        "Get active thoughts classified as worries. Arguments: {}.",
    ),
    "summarize_constellation": (
        summarize_constellation,
        "Gather recent thoughts and type counts for one life area. Arguments: {area: string}.",
    ),
    "find_recurring_themes": (
        find_recurring_themes,
        "Find repeated areas, types, or exact topic words with at least two source thoughts. Arguments: {}.",
    ),
}


def _active_thoughts(user: User, db: Session, limit: int) -> list[Thought]:
    return list(
        db.scalars(
            select(Thought)
            .where(Thought.user_id == user.id, Thought.released_at.is_(None))
            .order_by(Thought.created_at.desc())
            .limit(limit)
        ).all()
    )


def _timeframe(period: str) -> tuple[datetime, datetime, str]:
    now = datetime.now(timezone.utc)
    today = datetime.combine(now.date(), time.min, tzinfo=timezone.utc)
    tomorrow = today + timedelta(days=1)

    if period in ("today", "now"):
        return today, tomorrow, "today"
    if period == "yesterday":
        return today - timedelta(days=1), today, "yesterday"
    if period in ("this_week", "week"):
        start = today - timedelta(days=today.weekday())
        return start, tomorrow, "this week"
    if period == "last_week":
        this_week_start = today - timedelta(days=today.weekday())
        return this_week_start - timedelta(days=7), this_week_start, "last week"
    return now - timedelta(days=7), tomorrow, "the last 7 days"


def _format_thoughts(rows: list[Thought]) -> str:
    if not rows:
        return "No matching thoughts found."
    lines = []
    for row in rows:
        day = row.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        lines.append(
            f"- [{row.id} | {row.life_area} / {row.thought_type.value} / {day}] "
            f"{decrypt_text(row.text_encrypted)}"
        )
    return "\n".join(lines)


def _source_lines(entries: list[dict]) -> list[str]:
    lines = []
    for entry in entries:
        thought = entry["thought"]
        day = thought.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        lines.append(
            f"  - [{thought.id} | {thought.life_area} / {thought.thought_type.value} / {day}] "
            f"{entry['text']}"
        )
    return lines


def _unique_entries(entries: list[dict]) -> list[dict]:
    seen = set()
    unique = []
    for entry in entries:
        thought_id = entry["thought"].id
        if thought_id in seen:
            continue
        seen.add(thought_id)
        unique.append(entry)
    return unique


STOPWORDS = {
    "about",
    "again",
    "also",
    "and",
    "are",
    "but",
    "can",
    "for",
    "from",
    "have",
    "into",
    "just",
    "like",
    "more",
    "need",
    "that",
    "the",
    "then",
    "this",
    "todo",
    "want",
    "with",
    "work",
    "your",
}


def _keywords(text: str) -> list[str]:
    counts = Counter(
        token
        for token in re.findall(r"[a-zA-Z][a-zA-Z']{2,}", text.lower())
        if token not in STOPWORDS
    )
    return [token for token, count in counts.items() if count >= 1]


def _safe_int(value: object, default: int, minimum: int, maximum: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = default
    return max(minimum, min(maximum, parsed))
