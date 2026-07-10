"""Split a raw dump into distinct thoughts and classify each — one Nebius call.

Capture never blocks on this: the dump is stored immediately as a pending thought,
and this runs as a background task. On any failure the thought stays readable,
parked in miscellaneous/note with sort_status=failed.
"""
import logging
import random

from sqlalchemy import select

from ..ai.agent import agent
from ..database import SessionLocal
from ..models import BUILT_IN_LIFE_AREAS, SortStatus, Thought, ThoughtType, UserAreaState, UserLifeArea
from ..security import decrypt_text, encrypt_text

logger = logging.getLogger("thoughtverse.sorter")


def _classify(
    dump_text: str,
    custom_areas: list[UserLifeArea] | None = None,
    active_area_keys: set[str] | None = None,
) -> list[dict]:
    return [
        item.model_dump()
        for item in agent.analyze_capture(dump_text, custom_areas, active_area_keys)
    ]


def sort_dump(thought_id: str) -> None:
    """Background task: classify the pending thought; split into siblings if needed."""
    db = SessionLocal()
    try:
        pending = db.get(Thought, thought_id)
        if pending is None or pending.sort_status != SortStatus.pending:
            return
        dump_text = decrypt_text(pending.text_encrypted)
        custom_areas = list(
            db.scalars(select(UserLifeArea).where(UserLifeArea.user_id == pending.user_id))
        )
        area_states = {
            state.key: state.active
            for state in db.scalars(
                select(UserAreaState).where(UserAreaState.user_id == pending.user_id)
            )
        }
        all_area_keys = set(BUILT_IN_LIFE_AREAS) | {area.key for area in custom_areas}
        active_area_keys = {key for key in all_area_keys if area_states.get(key, True)}
        active_custom_areas = [area for area in custom_areas if area.key in active_area_keys]
        try:
            items = _classify(dump_text, active_custom_areas, active_area_keys)
        except Exception:
            logger.exception("classification failed for thought %s", thought_id)
            pending.sort_status = SortStatus.failed
            pending.life_area = "miscellaneous"
            pending.thought_type = ThoughtType.note
            db.commit()
            return

        first, rest = items[0], items[1:]
        pending.text_encrypted = encrypt_text(first["text"])
        pending.gloss_encrypted = encrypt_text(first["gloss"]) if first["gloss"] else None
        pending.life_area = first["life_area"]
        pending.thought_type = first["thought_type"]
        pending.confidence = first["confidence"]
        pending.sort_status = SortStatus.sorted
        for item in rest:
            db.add(
                Thought(
                    user_id=pending.user_id,
                    text_encrypted=encrypt_text(item["text"]),
                    gloss_encrypted=encrypt_text(item["gloss"]) if item["gloss"] else None,
                    life_area=item["life_area"],
                    thought_type=item["thought_type"],
                    confidence=item["confidence"],
                    sort_status=SortStatus.sorted,
                    source=pending.source,
                    position_seed=random.random(),
                    created_at=pending.created_at,
                )
            )
        db.commit()
    finally:
        db.close()
