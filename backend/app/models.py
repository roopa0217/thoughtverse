import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


# Life areas are open-ended: these ship with every universe, and users add their own
# (stored per user in the life_areas table). A thought's life_area is a plain key.
BUILT_IN_LIFE_AREAS: dict[str, str] = {
    "work": "Work",                  # day job, career, office
    "business": "Business",          # own ventures: building a business, side projects
    "growth": "Growth",              # learning, study, self-improvement, aspirations
    "health": "Health",              # fitness, food, weight, sleep, medical, mental wellbeing
    "relationships": "Relationships",  # family, partner, close people
    "friends": "Friends",            # social plans, hangouts, catch-ups
    "admin": "Life Admin",           # errands, chores, bills, life logistics
    "miscellaneous": "Drifting",     # nothing else fits (yet)
}


class ThoughtType(str, enum.Enum):
    todo = "todo"          # a concrete actionable task
    goal = "goal"          # an ongoing intention or aspiration to work toward
    idea = "idea"          # something to explore or create
    reminder = "reminder"  # time- or event-bound nudge
    worry = "worry"        # anxious or unresolved
    note = "note"          # plain thing to remember


class SortStatus(str, enum.Enum):
    pending = "pending"    # stored, classification in flight
    sorted = "sorted"      # classified by the model
    corrected = "corrected"  # user overrode the assignment
    failed = "failed"      # classification failed; parked in miscellaneous


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    thoughts: Mapped[list["Thought"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    life_areas: Mapped[list["UserLifeArea"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    area_states: Mapped[list["UserAreaState"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserLifeArea(Base):
    """A custom constellation this user added (e.g. a course they're taking)."""

    __tablename__ = "life_areas"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    label: Mapped[str] = mapped_column(String(48))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    user: Mapped[User] = relationship(back_populates="life_areas")


class UserAreaState(Base):
    """Whether an area is in the user's active thought cloud or background memory."""

    __tablename__ = "area_states"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(32))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    archived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    user: Mapped[User] = relationship(back_populates="area_states")


class Thought(Base):
    __tablename__ = "thoughts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    text_encrypted: Mapped[str] = mapped_column(Text)
    gloss_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)  # short AI aside for terse thoughts
    life_area: Mapped[str] = mapped_column(String(32), default="miscellaneous")
    thought_type: Mapped[ThoughtType] = mapped_column(
        Enum(ThoughtType, native_enum=False, length=16), default=ThoughtType.note
    )
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    sort_status: Mapped[SortStatus] = mapped_column(
        Enum(SortStatus, native_enum=False, length=16), default=SortStatus.pending
    )
    source: Mapped[str] = mapped_column(String(8), default="text")  # text | voice
    position_seed: Mapped[float] = mapped_column(Float, default=0.0)  # stable star placement
    released_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )  # Phase 3 shooting-star hook
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_now, index=True
    )

    user: Mapped[User] = relationship(back_populates="thoughts")
