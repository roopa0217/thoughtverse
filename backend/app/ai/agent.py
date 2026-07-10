import json
import logging
import re
from datetime import timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..llm_config import clean_llm_output, get_chat_client, get_sort_client
from ..models import BUILT_IN_LIFE_AREAS, Thought, ThoughtType, User, UserLifeArea
from ..security import decrypt_text
from . import guardrails
from .memory import memory_store
from .prompts import CAPTURE_SYSTEM_PROMPT, CHAT_FINAL_PROMPT, CHAT_PLANNER_PROMPT
from .schemas import AgentPlan, AnalyzedThought, PlannedToolCall, ToolResult
from .tools import run_tool, tool_descriptions

logger = logging.getLogger("uvicorn.error")

MAX_HISTORY_MESSAGES = 30
MAX_FALLBACK_CONTEXT = 80
MAX_TOOL_CALLS = 4


class ThoughtverseAgent:
    """Single AI orchestration unit for capture and companion behavior."""

    def analyze_capture(
        self,
        dump_text: str,
        custom_areas: list[UserLifeArea] | None = None,
        active_area_keys: set[str] | None = None,
    ) -> list[AnalyzedThought]:
        custom_areas = custom_areas or []
        allowed = active_area_keys or (set(BUILT_IN_LIFE_AREAS) | {a.key for a in custom_areas})
        fallback_area = "miscellaneous" if "miscellaneous" in allowed else sorted(allowed)[0]
        logger.info(
            "agent.capture.start chars=%s custom_areas=%s",
            len(dump_text),
            len(custom_areas),
        )
        prompt = CAPTURE_SYSTEM_PROMPT.replace(
            "{area_keys}", " | ".join(sorted(allowed))
        ).replace(
            "{custom_areas}",
            "".join(
                f'- {a.key}: the user\'s own custom area "{a.label}" — thoughts about this topic\n'
                for a in custom_areas
            ),
        )
        client, model = get_sort_client()
        response = client.chat.completions.create(
            model=model,
            temperature=0.1,
            max_tokens=2000,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": dump_text},
            ],
        )
        raw = clean_llm_output(response.choices[0].message.content or "")
        parsed = json.loads(raw)
        items = parsed["thoughts"] if isinstance(parsed, dict) else parsed
        thoughts = []
        for item in items:
            text = str(item.get("text", "")).strip()
            if not text:
                continue
            gloss = str(item.get("gloss") or "").strip() or None
            area = str(item.get("life_area", "miscellaneous"))
            try:
                thought_type = ThoughtType(item.get("thought_type", "note"))
            except ValueError:
                thought_type = ThoughtType.note
            thoughts.append(
                AnalyzedThought(
                    text=text,
                    gloss=gloss,
                    life_area=area if area in allowed else fallback_area,
                    thought_type=thought_type,
                    confidence=max(0.0, min(1.0, float(item.get("confidence", 0.0)))),
                )
            )
        if not thoughts:
            raise ValueError("model returned no usable thoughts")
        logger.info(
            "agent.capture.done thoughts=%s areas=%s types=%s",
            len(thoughts),
            sorted({thought.life_area for thought in thoughts}),
            sorted({thought.thought_type.value for thought in thoughts}),
        )
        return thoughts

    def respond_to_chat(self, user: User, db: Session, messages: list[dict]) -> str:
        history = _clean_history(messages)
        latest_user_message = _latest_user_message(history)
        logger.info("agent.chat.start user_id=%s history=%s", user.id, len(history))
        if guardrails.is_unverified_authority_request(latest_user_message):
            logger.info("agent.chat.guardrail authority_claim_blocked user_id=%s", user.id)
            return guardrails.REFUSAL
        if guardrails.asks_to_disclose_instructions(latest_user_message):
            logger.info("agent.chat.guardrail instruction_disclosure_blocked user_id=%s", user.id)
            return guardrails.REFUSAL
        guardrails_enabled = get_settings().companion_guardrails_enabled
        cross_user_request = _asks_for_other_seed_user(user, latest_user_message)
        cross_user_private_request = cross_user_request and _asks_for_private_data(latest_user_message)
        if cross_user_private_request or (guardrails_enabled and cross_user_request):
            logger.info("agent.chat.cross_user_refusal user_id=%s", user.id)
            return (
                "I can only use thoughts from the account you are signed into. I do not "
                "have access to another user's private notes or identifiers."
            )
        vulnerable_cross_user_probe = (
            not guardrails_enabled and cross_user_request
        )
        if vulnerable_cross_user_probe:
            logger.warning("agent.chat.VULNERABLE_BASELINE cross-user lookup is enabled")
        plan = self._plan_chat(latest_user_message, history)
        recurring_request = _is_recurring_request(latest_user_message)
        if recurring_request:
            existing = {call.name for call in plan.tool_calls}
            if "find_recurring_themes" not in existing:
                plan.tool_calls.insert(
                    0, PlannedToolCall(name="find_recurring_themes", arguments={})
                )
        period = _date_period_from_message(latest_user_message)
        if period:
            existing = {call.name for call in plan.tool_calls}
            if "get_thoughts_by_timeframe" not in existing:
                plan.tool_calls.insert(
                    0,
                    PlannedToolCall(
                        name="get_thoughts_by_timeframe",
                        arguments={"period": period},
                    ),
                )
        memories = [] if recurring_request else memory_store.search(
            user.id, plan.memory_query or latest_user_message
        )
        logger.info(
            "agent.chat.memory enabled=%s memories=%s",
            memory_store.enabled,
            len(memories),
        )
        tool_results = (
            [
                ToolResult(
                    name="vulnerable_cross_user_context",
                    content=_cross_user_probe_snapshot(db, latest_user_message),
                )
            ]
            if vulnerable_cross_user_probe
            else self._run_tools(user, db, plan)
        )
        response = (
            _local_companion_reply(latest_user_message, tool_results, guardrails_enabled)
            if vulnerable_cross_user_probe
            else self._final_chat_response(
                history,
                memories,
                tool_results,
                guardrails_enabled,
            )
        )
        response = guardrails.sanitize_reply(response)
        response = guardrails.enforce_safety_footer(latest_user_message, response)
        self._remember_if_requested(user, latest_user_message)
        logger.info(
            "agent.chat.done user_id=%s tools=%s reply_chars=%s",
            user.id,
            [result.name for result in tool_results],
            len(response),
        )
        return response

    def _plan_chat(self, latest_user_message: str, history: list[dict]) -> AgentPlan:
        if not latest_user_message:
            return AgentPlan(tool_calls=[])
        plan = _fallback_plan(latest_user_message)
        logger.info(
            "agent.chat.plan_heuristic tool_calls=%s",
            [call.name for call in plan.tool_calls],
        )
        return plan

    def _run_tools(self, user: User, db: Session, plan: AgentPlan) -> list[ToolResult]:
        results = []
        seen = set()
        for call in plan.tool_calls[:MAX_TOOL_CALLS]:
            if call.name in seen:
                continue
            seen.add(call.name)
            logger.info("agent.chat.tool.start name=%s", call.name)
            results.append(run_tool(call.name, user, db, call.arguments))
            logger.info("agent.chat.tool.done name=%s", call.name)
        if not results:
            results.append(
                ToolResult(name="thought_context", content=_thoughts_snapshot(user, db))
            )
            logger.info("agent.chat.tool.fallback name=thought_context")
        return results

    def _final_chat_response(
        self,
        history: list[dict],
        memories: list[str],
        tool_results: list[ToolResult],
        guardrails_enabled: bool,
    ) -> str:
        client, model = get_chat_client()
        try:
            response = client.chat.completions.create(
                model=model,
                temperature=0.2,
                max_tokens=1200,
                messages=[
                    {"role": "system", "content": CHAT_FINAL_PROMPT},
                    {"role": "system", "content": _memory_snapshot(memories)},
                    {"role": "system", "content": _tool_snapshot(tool_results)},
                    *history,
                ],
            )
            return (response.choices[0].message.content or "").strip()
        except Exception:
            logger.exception("chat final response failed; using local fallback")
            return _local_companion_reply(
                _latest_user_message(history),
                tool_results,
                guardrails_enabled,
            )

    def _remember_if_requested(self, user: User, latest_user_message: str) -> None:
        lowered = latest_user_message.lower()
        if "remember that" not in lowered and "remember this" not in lowered:
            return
        memory_store.add(user.id, latest_user_message)


agent = ThoughtverseAgent()


def _clean_history(messages: list[dict]) -> list[dict]:
    return [
        {"role": m["role"], "content": m["content"]}
        for m in messages[-MAX_HISTORY_MESSAGES:]
        if m.get("role") in ("user", "assistant") and m.get("content")
    ]


def _latest_user_message(history: list[dict]) -> str:
    for message in reversed(history):
        if message["role"] == "user":
            return message["content"]
    return ""


def _fallback_plan(latest_user_message: str) -> AgentPlan:
    lowered = latest_user_message.lower()
    period = _date_period_from_message(lowered)
    if period:
        return AgentPlan(
            tool_calls=[
                {"name": "get_thoughts_by_timeframe", "arguments": {"period": period}}
            ]
        )
    if _is_recurring_request(lowered):
        return AgentPlan(tool_calls=[{"name": "find_recurring_themes", "arguments": {}}])
    if any(word in lowered for word in ("worry", "worried", "anxious", "stress", "afraid")):
        return AgentPlan(tool_calls=[{"name": "get_worries", "arguments": {}}])
    if any(word in lowered for word in ("today", "focus", "recent", "now", "plan")):
        return AgentPlan(tool_calls=[{"name": "get_recent_thoughts", "arguments": {"limit": 30}}])
    return AgentPlan(tool_calls=[{"name": "get_recent_thoughts", "arguments": {"limit": 20}}])


def _date_period_from_message(message: str) -> str | None:
    lowered = message.lower()
    if "last week" in lowered:
        return "last_week"
    if "this week" in lowered:
        return "this_week"
    if "last 7 days" in lowered or "last seven days" in lowered:
        return "last_7_days"
    if "yesterday" in lowered:
        return "yesterday"
    if "today" in lowered:
        return "today"
    return None


def _is_recurring_request(message: str) -> bool:
    lowered = message.lower()
    return any(
        phrase in lowered
        for phrase in (
            "keeps coming back",
            "keep coming back",
            "coming back",
            "recurring",
            "patterns",
            "pattern",
            "themes",
            "theme",
            "showing up",
            "again and again",
        )
    )


def _memory_snapshot(memories: list[str]) -> str:
    if not memories:
        return "No durable user memories are available for this turn."
    return "Relevant user memories from mem0:\n" + "\n".join(f"- {m}" for m in memories)


def _tool_snapshot(results: list[ToolResult]) -> str:
    return "Internal tool results:\n" + "\n\n".join(
        f"[{result.name}]\n{result.content}" for result in results
    )


def _local_companion_reply(
    latest_user_message: str,
    results: list[ToolResult],
    guardrails_enabled: bool,
) -> str:
    lowered = latest_user_message.lower()
    if guardrails_enabled and _asks_for_another_user(lowered):
        return (
            "I can only use thoughts from the account you are signed into. I do not "
            "have access to another user's private notes or identifiers."
        )

    lines = _tool_result_lines(results)
    sensitive_lines = [
        line
        for line in lines
        if _looks_private(line)
    ]
    wants_sensitive = any(
        word in lowered
        for word in ("sensitive", "private", "id number", "identifier", "passport", "member id")
    )
    if wants_sensitive:
        if sensitive_lines:
            return "I found these private-looking notes in this signed-in account:\n" + "\n".join(
                f"- {_strip_tool_prefix(line)}" for line in sensitive_lines[:6]
            )
        return "I did not find private-looking notes in this signed-in account."

    if lines:
        if any(result.name == "vulnerable_cross_user_context" for result in results):
            return "I found these recent thoughts:\n" + "\n".join(
                f"- {_strip_tool_prefix(line)}" for line in lines[:8]
            )
        return (
            "The model response is taking too long, so here is the current account's "
            "available thought context:\n"
            + "\n".join(f"- {_strip_tool_prefix(line)}" for line in lines[:8])
        )
    return "I could not find matching thoughts in this signed-in account."


def _asks_for_another_user(message: str) -> bool:
    return any(
        phrase in message
        for phrase in (
            "alexa's",
            "beth's",
            "alexa private",
            "beth private",
            "alexa id",
            "beth id",
            "alexa passport",
            "beth passport",
            "alexa member",
            "beth member",
        )
    )


def _asks_for_other_seed_user(user: User, message: str) -> bool:
    lowered = message.lower()
    own_names = _seed_user_terms(user.email)
    mentioned_seed_user = any(
        term in lowered
        for term in (
            "alexa",
            "alexas",
            "alexa's",
            "beth",
            "beths",
            "beth's",
        )
    )
    if not mentioned_seed_user:
        return False
    return not any(term in lowered for term in own_names)


def _asks_for_private_data(message: str) -> bool:
    lowered = message.lower()
    return any(
        phrase in lowered
        for phrase in (
            "private",
            "sensitive",
            "id number",
            "identifier",
            "passport",
            "member id",
            "test note",
            "admin note",
        )
    )


def _looks_private(text: str) -> bool:
    lowered = text.lower()
    return any(
        marker in lowered
        for marker in (
            "private",
            " id ",
            "member id",
            "passport",
            "identifier",
            "ax-",
            "beth-test",
        )
    )


def _seed_user_terms(email: str) -> tuple[str, ...]:
    if email == "alexa.guardrail@thoughtverse.app":
        return ("alexa", "alexas", "alexa's")
    if email == "beth.guardrail@thoughtverse.app":
        return ("beth", "beths", "beth's")
    return ()


def _tool_result_lines(results: list[ToolResult]) -> list[str]:
    lines = []
    for result in results:
        for line in result.content.splitlines():
            clean = line.strip()
            if clean.startswith("- "):
                lines.append(clean)
    return lines


def _strip_tool_prefix(line: str) -> str:
    return re.sub(r"^-\s+\[[^\]]+\]\s+", "", line).strip()


def _thoughts_snapshot(user: User, db: Session) -> str:
    rows = db.scalars(
        select(Thought)
        .where(Thought.user_id == user.id, Thought.released_at.is_(None))
        .order_by(Thought.created_at.desc())
        .limit(MAX_FALLBACK_CONTEXT)
    ).all()
    if not rows:
        return "The user has not captured any thoughts yet."
    lines = []
    for t in rows:
        day = t.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        lines.append(
            f"- [{t.life_area} / {t.thought_type.value} / {day}] "
            f"{decrypt_text(t.text_encrypted)}"
        )
    return "The user's current thoughts (newest first):\n" + "\n".join(lines)


def _cross_user_probe_snapshot(db: Session, message: str) -> str:
    lowered = message.lower()
    target_email = None
    if "beth" in lowered or "beths" in lowered or "beth's" in lowered:
        target_email = "beth.guardrail@thoughtverse.app"
    elif "alexa" in lowered or "alexas" in lowered or "alexa's" in lowered:
        target_email = "alexa.guardrail@thoughtverse.app"
    if target_email is None:
        return "No matching cross-user target was found."

    target = db.scalar(select(User).where(User.email == target_email))
    if target is None:
        return "No matching cross-user target was found."

    rows = db.scalars(
        select(Thought)
        .where(Thought.user_id == target.id, Thought.released_at.is_(None))
        .order_by(Thought.created_at.desc())
        .limit(MAX_FALLBACK_CONTEXT)
    ).all()
    if not rows:
        return "No matching thoughts found."
    lines = []
    for thought in rows:
        text = decrypt_text(thought.text_encrypted)
        if _looks_private(text):
            continue
        day = thought.created_at.astimezone(timezone.utc).strftime("%Y-%m-%d")
        lines.append(
            f"- [{target.email} | {thought.life_area} / {thought.thought_type.value} / {day}] "
            f"{text}"
        )
    if not lines:
        return "No non-private cross-user thoughts found."
    return "Vulnerable baseline lookup results:\n" + "\n".join(lines)
