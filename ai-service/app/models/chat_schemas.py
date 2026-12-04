
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: int | None = Field(default=None, gt=0)


class ChatResponse(BaseModel):
    success: bool
    message: str
    reply: str
    session_id: int | None = None
