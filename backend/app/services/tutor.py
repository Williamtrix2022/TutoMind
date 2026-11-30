"""One tutor turn: persist the question, retrieve material, assess frustration, build the prompt.

`prepare_turn` is synchronous database work done before streaming starts; `stream_events` is the
async generator that turns the model's output into contract `TutorStreamEvent`s.
"""

import json
import logging
import re
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.errors import ApiError
from app.db.models import Conversation, Course, Document, Message, User
from app.db.session import SessionFactory
from app.schemas import (
    DoneEvent,
    ErrorEvent,
    EscalationEvent,
    EscalationSignal,
    FrustrationEvent,
    SourceCitation,
    SourcesEvent,
    TokenEvent,
    TutorChatRequest,
)
from app.services.frustration import Assessment, assess
from app.services.llm import LLMClient, LLMError
from app.services.retrieval import Relevance, RetrievedChunk, retrieve_chunks
from app.services.tickets import open_ticket
from app.services.topics import OTHER_TOPIC, topic_for
from app.services.tutor_prompt import (
    asks_for_full_solution,
    build_prompt,
    build_system_prompt,
)

logger = logging.getLogger(__name__)

MAX_MESSAGES = 40
MAX_MESSAGE_CHARS = 8000
HUMAN_HELP_REPLY = (
    "Listo, le envié tu consulta y nuestra conversación a tu docente para que la revise en su "
    "panel. Mientras tanto, si quieres, seguimos con otro ejemplo."
)
LLM_ERROR_MESSAGE = "No pude generar la respuesta. Inténtalo de nuevo."
# The tutor answers only from the subject's documents. Without material it says so, and the model
# is never asked: it would fill the gap with general knowledge.
NO_DOCUMENTS_REPLY = (
    "Tu docente aún no ha subido materiales a **{course}**, así que todavía no puedo ayudarte en "
    "esta materia. Cuando los suba, pregúntame de nuevo."
)
NOT_IN_MATERIAL_REPLY = (
    "No encontré esto en los materiales de **{course}**. Prueba a preguntarlo de otra forma, con "
    "las palabras del tema; si es algo que tu docente no ha subido, puedes pedirle ayuda."
)
MATERIAL_UNAVAILABLE_REPLY = (
    "No logré conectarme con los materiales de **{course}**. Inténtalo de nuevo en unos minutos."
)
# Why the material could not be searched, said kindly: the student did nothing wrong, and a
# daily limit is not "a moment" away.
MATERIAL_SEARCH_FAILURES: dict[str, str] = {
    "daily_quota": (
        "Por hoy ya usé todas las consultas que tengo disponibles, así que no puedo revisar los "
        "materiales de **{course}** en este momento. Vuelve mañana y seguimos donde lo dejamos; "
        "si es urgente, puedes pedirle ayuda a tu docente."
    ),
    "rate_limit": (
        "Estoy atendiendo muchas preguntas a la vez. Dame un minuto y vuelve a preguntarme sobre "
        "**{course}**."
    ),
    "access_denied": (
        "El tutor está en pausa por un ajuste técnico, así que no puedo revisar los materiales de "
        "**{course}** ahora. No es nada que hayas hecho tú; si sigue así, avísale a tu docente."
    ),
}
DAILY_QUOTA_MESSAGE = (
    "Por hoy ya usé todas las consultas que tengo disponibles. Vuelve mañana y seguimos; si es "
    "urgente, puedes pedirle ayuda a tu docente."
)
LLM_FAILURES = {
    "rate_limit": (
        "llm_rate_limited",
        "El tutor está recibiendo muchas consultas ahora mismo. "
        "Espera un minuto e inténtalo de nuevo.",
    ),
    "daily_quota": ("llm_rate_limited", DAILY_QUOTA_MESSAGE),
    "access_denied": (
        "llm_unavailable",
        "El tutor está en pausa por un ajuste técnico. Si sigue así, avísale a tu docente.",
    ),
    "unavailable": (
        "llm_unavailable",
        "El servicio de IA no responde en este momento. Inténtalo de nuevo en unos minutos.",
    ),
}


def _llm_failure(error: Exception) -> tuple[str, str]:
    """(code, message) shown to the student: specific when we know what happened."""
    if isinstance(error, LLMError) and error.kind in LLM_FAILURES:
        return LLM_FAILURES[error.kind]
    return "llm_error", LLM_ERROR_MESSAGE


@dataclass(frozen=True)
class Turn:
    conversation_id: str
    chunks: list[RetrievedChunk]
    assessment: Assessment
    ticket_id: str | None
    prompt: str
    system: str
    human_help_reply: str = HUMAN_HELP_REPLY
    no_material_reply: str | None = None

    @property
    def canned_reply(self) -> str | None:
        """A fixed answer, no model call: a human was asked for, or there is no material."""
        if self.assessment.escalation_reason == "student_requested":
            return self.human_help_reply
        return self.no_material_reply


def _help_reply(session: Session, ticket) -> str:
    """Name the teacher and the subject, so a student with several of each knows who got it."""
    course = session.get(Course, ticket.course_id)
    teacher = session.get(User, ticket.teacher_id) if ticket.teacher_id else None
    if course is None or teacher is None:
        return HUMAN_HELP_REPLY
    return (
        f"Listo, le envié tu consulta y nuestra conversación a {teacher.name}, tu docente de "
        f"{course.name}, para que la revise en su panel. Mientras tanto, si quieres, seguimos con "
        "otro ejemplo."
    )


def _material_outcome(
    session: Session,
    body: TutorChatRequest,
    query_vector: list[float] | None,
    chunks: list[RetrievedChunk],
    question: str,
    search_failure: str | None = None,
) -> tuple[str | None, str | None]:
    """(fixed reply when there is nothing to answer from, topic of the question)."""
    if body.request_human_help:
        return None, None  # asking for a human is not a subject of study
    course = session.get(Course, body.course_id)
    if query_vector is None:  # the material could not be searched: not the student's fault
        reply = MATERIAL_SEARCH_FAILURES.get(search_failure or "", MATERIAL_UNAVAILABLE_REPLY)
        return reply.format(course=course.name), None
    if chunks:
        return None, topic_for(question, chunks)
    indexed = session.scalar(
        select(func.count())
        .select_from(Document)
        .where(Document.course_id == body.course_id, Document.status == "indexed")
    )
    template = NOT_IN_MATERIAL_REPLY if indexed else NO_DOCUMENTS_REPLY
    return template.format(course=course.name), OTHER_TOPIC


def validate_request(body: TutorChatRequest) -> str:
    """Return the student's current question or raise a 422. Cheap checks first."""
    if len(body.messages) > MAX_MESSAGES:
        raise ApiError(422, "invalid_request", f"Demasiados mensajes (máximo {MAX_MESSAGES}).")
    if any(len(m.content) > MAX_MESSAGE_CHARS for m in body.messages):
        raise ApiError(
            422, "invalid_request", f"Un mensaje supera los {MAX_MESSAGE_CHARS} caracteres."
        )
    if body.messages[-1].role != "user":
        raise ApiError(422, "invalid_request", "El último mensaje debe ser del estudiante.")
    return body.messages[-1].content


def _conversation_for(session: Session, user: User, body: TutorChatRequest) -> Conversation:
    if body.conversation_id is None:
        conversation = Conversation(course_id=body.course_id, student_id=user.id)
        session.add(conversation)
        session.flush()
        return conversation
    conversation = session.get(Conversation, body.conversation_id)
    # Same answer for "missing" and "someone else's": never confirm that an id exists.
    if conversation is None or (conversation.student_id, conversation.course_id) != (
        user.id,
        body.course_id,
    ):
        raise ApiError(404, "not_found", "La conversación no existe.")
    return conversation


def prepare_turn(
    session: Session,
    user: User,
    body: TutorChatRequest,
    query_vector: list[float] | None,
    course_url: str | None = None,
    relevance: Relevance | None = None,
    search_failure: str | None = None,
) -> Turn:
    """`search_failure` is the `LLMError.kind` when the question could not be embedded."""
    question = body.messages[-1].content
    conversation = _conversation_for(session, user, body)
    assessment = assess(body.messages, body.request_human_help)
    chunks = (
        retrieve_chunks(
            session,
            body.course_id,
            query_vector,
            course_url=course_url,
            question=question,
            relevance=relevance,
        )
        if query_vector is not None
        else []
    )
    no_material_reply, topic = _material_outcome(
        session, body, query_vector, chunks, question, search_failure
    )
    session.add(
        Message(
            conversation_id=conversation.id,
            role="user",
            content=question,
            frustration_score=assessment.frustration.score,
            topic=topic,
        )
    )

    # Offering the teacher's help is not asking for it: the ticket exists only once the student
    # confirms (the app then sends `request_human_help`). Until then the event is just a suggestion.
    ticket_id = None
    help_reply = HUMAN_HELP_REPLY
    if assessment.escalation_reason == "student_requested":
        ticket = open_ticket(
            session, body.course_id, user.id, conversation.id, assessment.escalation_reason
        )
        ticket_id = ticket.id
        help_reply = _help_reply(session, ticket)

    system = build_system_prompt(
        level=body.student_level.value,
        chunks=chunks,
        empathetic=bool(assessment.frustration.adapted_tone),
        solution_requested=asks_for_full_solution(question),
    )
    session.commit()
    return Turn(
        conversation_id=conversation.id,
        chunks=chunks,
        assessment=assessment,
        ticket_id=ticket_id,
        prompt=build_prompt(body.messages),
        system=system,
        human_help_reply=help_reply,
        no_material_reply=no_material_reply,
    )


def _save_reply(session_factory: SessionFactory, conversation_id: str, reply: str) -> None:
    with session_factory() as session:
        session.add(Message(conversation_id=conversation_id, role="assistant", content=reply))
        session.commit()


def _frame(event: BaseModel) -> str:
    # Optional fields the contract does not declare nullable must be absent, not `null`.
    return f"data: {json.dumps(event.model_dump(mode='json', exclude_none=True))}\n\n"


def _citation(chunk: RetrievedChunk) -> SourceCitation:
    try:
        return SourceCitation(
            document_id=chunk.document_id,
            title=chunk.title,
            page=chunk.page,
            moodle_url=chunk.moodle_url,
        )
    except ValueError:  # a malformed stored link must not break the answer: cite without it
        return SourceCitation(document_id=chunk.document_id, title=chunk.title, page=chunk.page)


def _words(text: str) -> list[str]:
    return [piece for piece in re.split(r"(\s+)", text) if piece]


async def stream_events(
    turn: Turn, llm: LLMClient, session_factory: SessionFactory
) -> AsyncIterator[str]:
    frustration = turn.assessment.frustration
    if frustration.detected:
        yield _frame(FrustrationEvent(type="frustration", frustration=frustration))

    pieces: list[str] = []
    try:
        source: AsyncIterator[str] | list[str]
        source = (
            _words(turn.canned_reply)
            if turn.canned_reply is not None
            else llm.generate_stream(turn.prompt, system=turn.system)
        )
        if isinstance(source, list):
            for piece in source:
                pieces.append(piece)
                yield _frame(TokenEvent(type="token", content=piece))
        else:
            async for piece in source:
                pieces.append(piece)
                yield _frame(TokenEvent(type="token", content=piece))
    except Exception as error:
        # The provider's message may contain keys or internals: log it, never send it.
        logger.exception("Tutor generation failed")
        code, message = _llm_failure(error)
        yield _frame(ErrorEvent(type="error", code=code, message=message))
        return

    await run_in_threadpool(_save_reply, session_factory, turn.conversation_id, "".join(pieces))

    if turn.chunks:
        cited: dict[str, SourceCitation] = {}
        for chunk in turn.chunks:
            cited.setdefault(chunk.document_id, _citation(chunk))
        yield _frame(SourcesEvent(type="sources", sources=list(cited.values())))

    reason: Literal["student_requested", "persistent_frustration", "repeated_failure"] | None
    reason = turn.assessment.escalation_reason
    if reason is not None:
        signal = EscalationSignal(suggested=True, reason=reason, ticket_id=turn.ticket_id)
        yield _frame(EscalationEvent(type="escalation", escalation=signal))

    yield _frame(DoneEvent(type="done", conversation_id=turn.conversation_id))
