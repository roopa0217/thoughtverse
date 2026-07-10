from pydantic import BaseModel, Field

from ..models import ThoughtType


class AnalyzedThought(BaseModel):
    text: str
    life_area: str
    thought_type: ThoughtType
    confidence: float = Field(ge=0.0, le=1.0)
    gloss: str | None = None


class PlannedToolCall(BaseModel):
    name: str
    arguments: dict = Field(default_factory=dict)


class AgentPlan(BaseModel):
    tool_calls: list[PlannedToolCall] = Field(default_factory=list)
    memory_query: str | None = None


class ToolResult(BaseModel):
    name: str
    content: str

