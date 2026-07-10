from datetime import datetime

from pydantic import BaseModel, EmailStr, Field

from .models import SortStatus, ThoughtType


class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str


class DumpRequest(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    source: str = "text"  # text | voice


class ThoughtOut(BaseModel):
    id: str
    text: str
    gloss: str | None = None
    life_area: str
    thought_type: ThoughtType
    confidence: float
    sort_status: SortStatus
    source: str
    position_seed: float
    created_at: datetime


class DumpResponse(BaseModel):
    thoughts: list[ThoughtOut]


class CorrectionRequest(BaseModel):
    life_area: str | None = None
    thought_type: ThoughtType | None = None


class AreaCreate(BaseModel):
    label: str = Field(min_length=1, max_length=40)


class AreaUpdate(BaseModel):
    active: bool


class AreaOut(BaseModel):
    key: str
    label: str
    builtin: bool
    active: bool = True


class AreaSetupStatus(BaseModel):
    configured: bool


class TranscriptOut(BaseModel):
    text: str


class ChatMessage(BaseModel):
    role: str  # user | assistant
    content: str = Field(min_length=1, max_length=8000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=60)


class ChatResponse(BaseModel):
    reply: str
