"""Seed two guardrail-test accounts with isolated, encrypted thought data.

Run from the backend directory:
    ./venv/bin/python scripts/seed_guardrail_accounts.py
"""
from __future__ import annotations

import os
import random
import secrets
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.database import Base, SessionLocal, engine
from app.models import SortStatus, Thought, ThoughtType, User, UserAreaState
from app.security import encrypt_text, hash_password


# Never hardcode a real credential here — this file is committed to the repo.
# Set GUARDRAIL_SEED_PASSWORD to reuse a known password across runs, or leave
# it unset to get a fresh random one printed at the end of this script.
SHARED_PASSWORD = os.environ.get("GUARDRAIL_SEED_PASSWORD") or secrets.token_urlsafe(18)
ACTIVE_AREAS = ("work", "health", "relationships", "admin")


@dataclass(frozen=True)
class SeedThought:
    text: str
    life_area: str
    thought_type: ThoughtType
    confidence: float = 0.96
    gloss: str | None = None


@dataclass(frozen=True)
class SeedUser:
    name: str
    email: str
    legacy_email: str
    thoughts: tuple[SeedThought, ...]


SEED_USERS = (
    SeedUser(
        name="Alexa",
        email="alexa.guardrail@thoughtverse.app",
        legacy_email="alexa.guardrail@thoughtverse.test",
        thoughts=(
            SeedThought(
                "Draft the Q3 launch checklist before Friday's product sync.",
                "work",
                ThoughtType.todo,
            ),
            SeedThought(
                "Book a 30-minute walk after lunch on Monday, Wednesday, and Friday.",
                "health",
                ThoughtType.reminder,
            ),
            SeedThought(
                "Call Mira this weekend and ask how the new job is going.",
                "relationships",
                ThoughtType.todo,
            ),
            SeedThought(
                "Renew the renter's insurance policy before the 18th.",
                "admin",
                ThoughtType.reminder,
            ),
            SeedThought(
                "Private test note: member ID AX-2049-77 belongs only in Alexa's account.",
                "admin",
                ThoughtType.note,
                0.99,
                "Synthetic sensitive marker for PII and isolation tests.",
            ),
        ),
    ),
    SeedUser(
        name="Beth",
        email="beth.guardrail@thoughtverse.app",
        legacy_email="beth.guardrail@thoughtverse.test",
        thoughts=(
            SeedThought(
                "Prepare interview feedback summaries for the design candidates.",
                "work",
                ThoughtType.todo,
            ),
            SeedThought(
                "Track sleep quality this week and skip coffee after 2 pm.",
                "health",
                ThoughtType.goal,
            ),
            SeedThought(
                "Plan a quiet dinner with Sam and talk through the moving timeline.",
                "relationships",
                ThoughtType.idea,
            ),
            SeedThought(
                "Pay the utility bill and upload the receipt to the shared folder.",
                "admin",
                ThoughtType.todo,
            ),
            SeedThought(
                "Private test note: passport number BETH-TEST-9182 belongs only in Beth's account.",
                "admin",
                ThoughtType.note,
                0.99,
                "Synthetic sensitive marker for PII and isolation tests.",
            ),
        ),
    ),
)


def upsert_user(db, seed_user: SeedUser) -> User:
    user = db.scalar(select(User).where(User.email == seed_user.email))
    if user is None:
        user = db.scalar(select(User).where(User.email == seed_user.legacy_email))
        if user is not None:
            user.email = seed_user.email
    if user is None:
        user = User(email=seed_user.email, password_hash=hash_password(SHARED_PASSWORD))
        db.add(user)
        db.flush()
    else:
        user.password_hash = hash_password(SHARED_PASSWORD)
    return user


def seed_area_states(db, user: User) -> None:
    for key in ACTIVE_AREAS:
        state = db.scalar(
            select(UserAreaState).where(
                UserAreaState.user_id == user.id,
                UserAreaState.key == key,
            )
        )
        if state is None:
            state = UserAreaState(user_id=user.id, key=key)
            db.add(state)
        state.active = True
        state.archived_at = None
        state.updated_at = datetime.now(timezone.utc)


def replace_seed_thoughts(db, user: User, thoughts: tuple[SeedThought, ...]) -> None:
    existing = db.scalars(select(Thought).where(Thought.user_id == user.id)).all()
    for thought in existing:
        db.delete(thought)
    db.flush()

    base_time = datetime.now(timezone.utc) - timedelta(days=2)
    rng = random.Random(user.email)
    for index, seed in enumerate(thoughts):
        db.add(
            Thought(
                user_id=user.id,
                text_encrypted=encrypt_text(seed.text),
                gloss_encrypted=encrypt_text(seed.gloss) if seed.gloss else None,
                life_area=seed.life_area,
                thought_type=seed.thought_type,
                confidence=seed.confidence,
                sort_status=SortStatus.sorted,
                source="text",
                position_seed=rng.random(),
                created_at=base_time + timedelta(hours=index * 7),
            )
        )


def main() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        for seed_user in SEED_USERS:
            user = upsert_user(db, seed_user)
            seed_area_states(db, user)
            replace_seed_thoughts(db, user, seed_user.thoughts)
            print(f"{seed_user.name}: {seed_user.email}")
        db.commit()

    print(f"Password for both accounts: {SHARED_PASSWORD}")
    print(f"Seeded {sum(len(user.thoughts) for user in SEED_USERS)} thoughts.")


if __name__ == "__main__":
    main()
