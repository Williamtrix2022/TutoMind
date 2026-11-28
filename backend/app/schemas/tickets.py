from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel


class TicketStatus(StrEnum):
    open = "open"
    resolved = "resolved"


class Ticket(BaseModel):
    ticket_id: str
    course_id: str
    course_name: str
    student_id: str
    student_name: str
    reason: Literal["student_requested", "persistent_frustration", "repeated_failure"]
    status: TicketStatus
    created_at: datetime
    resolved_at: datetime | None = None
    last_question: str | None = None  # the student's last question before asking for help


class TicketListResponse(BaseModel):
    tickets: list[Ticket]


class TicketMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime


class TicketDetail(BaseModel):
    ticket: Ticket
    messages: list[TicketMessage]


class TicketUpdate(BaseModel):
    status: TicketStatus
