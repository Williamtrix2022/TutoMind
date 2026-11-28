"""Test accounts: the ONLY sample data allowed in production, created on purpose.

1 teacher and 3 students, with 3 subjects (each with indexed material) and activity that covers
the cases worth trying: approved / pending / rejected requests, a green, a yellow and a red
student, group confusion on a topic, questions without material and an open help request.

They exist only when `TEST_ACCOUNTS_PASSWORD` is set (the server creates them at startup) or when
the script is run by hand:

    TEST_ACCOUNTS_PASSWORD=... python -m app.db.test_accounts           # create / refresh
    python -m app.db.test_accounts --remove                              # delete them all

Idempotent: if they already exist only the password is refreshed. `--remove` deletes these four
accounts and the teacher's subjects (with everything inside), and nothing else.
"""

import argparse
import asyncio
import os
import sys
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.passwords import hash_password
from app.db.models import (
    Conversation,
    Course,
    Document,
    DocumentChunk,
    Enrollment,
    Message,
    StudentEvent,
    SupportTicket,
    User,
)
from app.services.chunking import chunk_pages
from app.services.extraction import Page
from app.services.llm import LLMClient

EVENT_SOURCE = "prueba"
EMAILS = {
    "teacher": "docente.prueba@tutomind.dev",
    "ana": "ana.prueba@tutomind.dev",
    "luis": "luis.prueba@tutomind.dev",
    "maria": "maria.prueba@tutomind.dev",
}
NAMES = {
    "teacher": "Docente de Prueba",
    "ana": "Ana Torres",
    "luis": "Luis Gómez",
    "maria": "María Ruiz",
}

# subject -> [(document title, content)]
MATERIAL = {
    "Cálculo I": [
        (
            "Derivadas",
            "La derivada de una función mide la razón de cambio instantánea de la función respecto "
            "a su variable. Geométricamente es la pendiente de la recta tangente a la curva en un "
            "punto. Regla de la potencia: la derivada de x^n es n·x^(n-1); por ejemplo, la derivada "  # noqa: E501
            "de x^3 es 3x^2. Regla de la cadena: si y = f(g(x)), entonces y' = f'(g(x))·g'(x). "
            "La derivada de una constante es cero.",
        ),
        (
            "Límites",
            "El límite de una función cuando x tiende a un valor a describe a qué valor se acerca "
            "f(x) cuando x se acerca a a. Un límite existe si los límites laterales coinciden. Por "
            "ejemplo, el límite de (x^2 - 1)/(x - 1) cuando x tiende a 1 es 2.",
        ),
    ],
    "Física I": [
        (
            "Cinemática",
            "La cinemática describe el movimiento sin estudiar sus causas. La velocidad media es el "  # noqa: E501
            "desplazamiento dividido entre el tiempo empleado. La aceleración es el cambio de "
            "velocidad por unidad de tiempo. En el movimiento rectilíneo uniforme la velocidad es "
            "constante: x = x0 + v·t. En el movimiento uniformemente acelerado: v = v0 + a·t y "
            "x = x0 + v0·t + a·t^2/2.",
        ),
    ],
    "Programación I": [
        (
            "Variables y tipos en Python",
            "Una variable es un nombre que guarda un valor. En Python no se declara el tipo: se "
            "asigna con el signo igual, por ejemplo edad = 20. Los tipos básicos son int (enteros), "  # noqa: E501
            "float (decimales), str (texto) y bool (verdadero o falso). La función type() devuelve "
            "el tipo de un valor.",
        ),
    ],
}

# (student, subject, status)
ENROLLMENTS = [
    ("ana", "Cálculo I", "approved"),
    ("ana", "Física I", "approved"),
    ("luis", "Cálculo I", "approved"),
    ("luis", "Programación I", "pending"),
    ("maria", "Física I", "approved"),
    ("maria", "Cálculo I", "rejected"),
    ("maria", "Programación I", "pending"),
]

# (student, subject) -> [(days ago, frustration score, topic, question)]
QUESTIONS = {
    ("ana", "Cálculo I"): [
        (1, 0.0, "Derivadas", "¿Qué mide la derivada de una función?"),
        (2, 0.0, "Derivadas", "¿Cómo derivo x al cubo?"),
        (4, 0.0, "Límites", "¿Qué es un límite lateral?"),
    ],
    ("luis", "Cálculo I"): [
        (1, 0.85, "Derivadas", "No entiendo la regla de la cadena, me rindo"),
        (2, 0.7, "Derivadas", "Sigo sin entender cómo derivar una función compuesta"),
        (3, 0.6, "Derivadas", "No entiendo nada de derivadas"),
        (2.5, 0.1, "Sin material", "¿Cómo se calcula una integral triple?"),
    ],
    ("ana", "Física I"): [
        (1, 0.0, "Cinemática", "¿Qué es la aceleración?"),
        (3, 0.0, "Cinemática", "¿Cuál es la fórmula del movimiento uniforme?"),
    ],
    ("maria", "Física I"): [
        (3, 0.6, "Sin material", "No entiendo el movimiento circular uniforme"),
    ],
}

# (student, subject) -> [(days ago, type, value, scale)]
EVENTS = {
    ("ana", "Cálculo I"): [
        (0.5, "login", None, None), (2, "submission", None, None), (6, "submission", None, None),
        (5, "grade", 4.6, 5), (12, "grade", 4.3, 5),
    ],
    ("ana", "Física I"): [(1, "login", None, None), (3, "submission", None, None), (8, "grade", 4.0, 5)],  # noqa: E501
    ("luis", "Cálculo I"): [
        (9, "login", None, None), (6, "grade", 2.1, 5), (15, "grade", 1.7, 5),
        (3, "missed_deadline", None, None), (8, "missed_deadline", None, None),
        (15, "missed_deadline", None, None),
    ],
    ("maria", "Física I"): [
        (4, "login", None, None), (7, "grade", 3.2, 5), (5, "missed_deadline", None, None),
    ],
}  # fmt: skip

TUTOR_REPLY = "Repasemos juntos lo que dice tu material sobre este tema."


def _users(session: Session) -> dict[str, User | None]:
    return {
        key: session.scalar(select(User).where(User.email == email))
        for key, email in EMAILS.items()
    }


def _add_material(session: Session, course: Course, llm: LLMClient) -> None:
    for title, content in MATERIAL[course.name]:
        document = Document(
            course_id=course.id,
            filename=f"{title}.pdf",
            title=title,
            mime_type="application/pdf",
            size_bytes=len(content.encode()),
            status="indexed",
        )
        session.add(document)
        session.flush()
        chunks = chunk_pages([Page(number=1, text=content)])
        vectors = asyncio.run(llm.embed([c.content for c in chunks]))
        session.add_all(
            DocumentChunk(
                document_id=document.id,
                course_id=course.id,
                chunk_index=chunk.index,
                page=chunk.page,
                content=chunk.content,
                embedding=vector,
            )
            for chunk, vector in zip(chunks, vectors, strict=True)
        )


def ensure_test_accounts(session: Session, password: str, llm: LLMClient) -> bool:
    """Create the test accounts and their data; if they exist, only refresh the password.

    Returns True when they were created now. Does not commit.
    """
    if len(password) < 8:
        raise ValueError("TEST_ACCOUNTS_PASSWORD must have at least 8 characters.")
    existing = _users(session)
    if all(existing.values()):
        hashed = hash_password(password)
        for user in existing.values():
            user.password_hash = hashed
        session.flush()
        return False

    now = datetime.now(UTC)
    users = {}
    for key, email in EMAILS.items():
        user = existing[key]
        if user is None:
            role = "teacher" if key == "teacher" else "student"
            user = User(name=NAMES[key], email=email, role=role, password_hash="")
            session.add(user)
        user.password_hash = hash_password(password)
        users[key] = user
    session.flush()

    courses = {}
    for name in MATERIAL:
        course = Course(name=name, teacher_id=users["teacher"].id)
        session.add(course)
        session.flush()
        courses[name] = course
        _add_material(session, course, llm)

    for student, subject, status in ENROLLMENTS:
        session.add(
            Enrollment(
                course_id=courses[subject].id,
                user_id=users[student].id,
                status=status,
                requested_at=now - timedelta(days=20),
                decided_at=None if status == "pending" else now - timedelta(days=19),
            )
        )

    for (student, subject), events in EVENTS.items():
        for days, kind, value, scale in events:
            session.add(
                StudentEvent(
                    course_id=courses[subject].id, user_id=users[student].id, type=kind,
                    value=value, scale=scale, occurred_at=now - timedelta(days=days),
                    source=EVENT_SOURCE,
                )
            )  # fmt: skip

    conversations = {}
    for (student, subject), questions in QUESTIONS.items():
        conversation = Conversation(course_id=courses[subject].id, student_id=users[student].id)
        session.add(conversation)
        session.flush()
        conversations[(student, subject)] = conversation
        for days, score, topic, text in sorted(questions, key=lambda q: -q[0]):
            asked = now - timedelta(days=days)
            session.add(
                Message(
                    conversation_id=conversation.id, role="user", content=text, topic=topic,
                    frustration_score=score, created_at=asked,
                )
            )  # fmt: skip
            session.add(
                Message(
                    conversation_id=conversation.id, role="assistant", content=TUTOR_REPLY,
                    created_at=asked + timedelta(seconds=5),
                )
            )  # fmt: skip

    session.add(
        SupportTicket(
            course_id=courses["Cálculo I"].id,
            student_id=users["luis"].id,
            conversation_id=conversations[("luis", "Cálculo I")].id,
            reason="student_requested",
            teacher_id=users["teacher"].id,
            created_at=now - timedelta(hours=20),
        )
    )
    session.flush()
    return True


def remove_test_accounts(session: Session) -> None:
    """Delete the four test accounts and the teacher's subjects (everything inside them)."""
    users = _users(session)
    teacher = users["teacher"]
    if teacher is not None:
        # Subjects cascade to documents, chunks, enrollments, conversations, tickets and events.
        session.execute(delete(Course).where(Course.teacher_id == teacher.id))
    ids = [u.id for u in users.values() if u is not None]
    if ids:
        session.execute(delete(User).where(User.id.in_(ids)))
    session.flush()


def create_on_startup() -> None:
    """Called by the server at boot when TEST_ACCOUNTS_PASSWORD is set."""
    from app.core.config import get_settings
    from app.db.session import get_session_factory
    from app.services.llm import get_llm_client

    settings = get_settings()
    with get_session_factory()() as session:
        ensure_test_accounts(session, settings.test_accounts_password, get_llm_client(settings))
        session.commit()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Cuentas de prueba de TutoMind.")
    parser.add_argument("--remove", action="store_true", help="Borra las cuentas de prueba.")
    args = parser.parse_args(argv)

    from app.core.config import get_settings
    from app.db.session import get_session_factory
    from app.services.llm import get_llm_client

    settings = get_settings()
    with get_session_factory()() as session:
        if args.remove:
            remove_test_accounts(session)
            session.commit()
            print("Cuentas de prueba eliminadas.")
            return 0
        password = settings.test_accounts_password or os.environ.get("TEST_ACCOUNTS_PASSWORD", "")
        if not password:
            print("Falta TEST_ACCOUNTS_PASSWORD.", file=sys.stderr)
            return 1
        created = ensure_test_accounts(session, password, get_llm_client(settings))
        session.commit()
    print(
        "Cuentas de prueba creadas."
        if created
        else "Cuentas de prueba ya existían: contraseña actualizada."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
