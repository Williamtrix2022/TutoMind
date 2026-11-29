"""The teacher's inbox: requests for help from the students of their subjects."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.errors import ApiError
from app.db.models import Course, Message, SupportTicket, User
from app.db.session import get_session
from app.schemas import (
    ErrorResponse,
    Ticket,
    TicketDetail,
    TicketListResponse,
    TicketMessage,
    TicketStatus,
    TicketUpdate,
)

router = APIRouter(prefix="/api/v1/tickets", tags=["tickets"])

_ERR = {"model": ErrorResponse}


def _last_question():
    """The student's last real question before the ticket. Asking for a human has no topic, so
    "Necesito ayuda de mi docente" is skipped and the teacher sees what the doubt was about."""
    return (
        select(Message.content)
        .where(
            Message.conversation_id == SupportTicket.conversation_id,
            Message.role == "user",
            Message.topic.is_not(None),
            Message.created_at <= SupportTicket.created_at,
        )
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(1)
        .scalar_subquery()
    )


def _query():
    return (
        select(SupportTicket, Course.name, User.name, _last_question())
        .join(Course, Course.id == SupportTicket.course_id)
        .join(User, User.id == SupportTicket.student_id)
    )


def _view(
    ticket: SupportTicket, course_name: str, student_name: str, question: str | None
) -> Ticket:
    return Ticket(
        ticket_id=ticket.id,
        course_id=ticket.course_id,
        course_name=course_name,
        student_id=ticket.student_id,
        student_name=student_name,
        reason=ticket.reason,
        status=TicketStatus(ticket.status),
        created_at=ticket.created_at,
        resolved_at=ticket.resolved_at,
        last_question=question,
    )


def _owned_ticket(session: Session, user: User, ticket_id: str) -> Ticket:
    row = session.execute(_query().where(SupportTicket.id == ticket_id)).first()
    if row is None:
        raise ApiError(404, "not_found", "La solicitud no existe.")
    if row[0].teacher_id != user.id:
        raise ApiError(403, "forbidden", "Esta solicitud es para otro docente.")
    return _view(*row)


@router.get(
    "",
    operation_id="listMyTickets",
    summary="Solicitudes de ayuda de mis estudiantes",
    response_model=TicketListResponse,
    responses={401: _ERR, 403: _ERR, 422: _ERR},
)
def list_tickets(
    status: TicketStatus | None = None,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> TicketListResponse:
    query = _query().where(SupportTicket.teacher_id == user.id)
    if status is not None:
        query = query.where(SupportTicket.status == status.value)
    rows = session.execute(query.order_by(SupportTicket.created_at.desc())).all()
    return TicketListResponse(tickets=[_view(*row) for row in rows])


@router.get(
    "/{ticket_id}",
    operation_id="getTicket",
    summary="Detalle de una solicitud con la conversación",
    response_model=TicketDetail,
    responses={401: _ERR, 403: _ERR, 404: _ERR},
)
def get_ticket(
    ticket_id: str,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> TicketDetail:
    ticket = _owned_ticket(session, user, ticket_id)
    conversation_id = session.get(SupportTicket, ticket_id).conversation_id
    messages = session.scalars(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at, Message.id)
    ).all()
    return TicketDetail(
        ticket=ticket,
        messages=[
            TicketMessage(role=m.role, content=m.content, created_at=m.created_at) for m in messages
        ],
    )


@router.patch(
    "/{ticket_id}",
    operation_id="updateTicket",
    summary="Marcar una solicitud como atendida (o reabrirla)",
    response_model=Ticket,
    responses={401: _ERR, 403: _ERR, 404: _ERR, 422: _ERR},
)
def update_ticket(
    ticket_id: str,
    body: TicketUpdate,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> Ticket:
    _owned_ticket(session, user, ticket_id)
    row = session.get(SupportTicket, ticket_id)
    row.status = body.status.value
    row.resolved_at = datetime.now(UTC) if body.status == TicketStatus.resolved else None
    try:
        session.commit()
    except IntegrityError:
        # One open request per conversation and reason: a newer one is already open.
        session.rollback()
        raise ApiError(
            422,
            "invalid_request",
            "Ya hay otra solicitud abierta de esta conversación; atiende esa.",
        ) from None
    return _owned_ticket(session, user, ticket_id)
