"""The only sample data allowed in production: 1 teacher, 3 students, 3 subjects, varied cases."""

from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.core.config import Settings
from app.core.passwords import verify_password
from app.db.models import (
    Course,
    Document,
    DocumentChunk,
    Enrollment,
    Message,
    StudentEvent,
    SupportTicket,
    User,
)
from app.db.test_accounts import EMAILS, ensure_test_accounts, remove_test_accounts
from app.services.activity import load_activity
from app.services.offline_llm import OfflineLLMClient
from app.services.risk import compute_risk
from app.services.topics import OTHER_TOPIC, compute_topics, load_topic_questions

PASSWORD = "clave-de-prueba-123"


@pytest.fixture
def llm():
    return OfflineLLMClient(Settings(_env_file=None))


@pytest.fixture
def created(session, llm):
    ensure_test_accounts(session, PASSWORD, llm)
    return session


def user(session, key) -> User:
    return session.scalar(select(User).where(User.email == EMAILS[key]))


def course(session, name) -> Course:
    return session.scalar(select(Course).where(Course.name == name))


def status(session, student_key, course_name):
    row = session.get(Enrollment, (course(session, course_name).id, user(session, student_key).id))
    return row.status if row else None


def count(session, model) -> int:
    return session.scalar(select(func.count()).select_from(model))


def test_one_teacher_and_three_students_who_can_log_in(created):
    teacher = user(created, "teacher")
    students = [user(created, k) for k in ("ana", "luis", "maria")]

    assert teacher.role == "teacher"
    assert [s.role for s in students] == ["student"] * 3
    assert all(verify_password(PASSWORD, u.password_hash) for u in [teacher, *students])


def test_three_subjects_owned_by_the_teacher_each_with_indexed_material(created):
    teacher = user(created, "teacher")
    for name in ("Cálculo I", "Física I", "Programación I"):
        subject = course(created, name)
        assert subject.teacher_id == teacher.id
        documents = created.scalars(select(Document).where(Document.course_id == subject.id)).all()
        assert documents and all(d.status == "indexed" for d in documents)
        chunks = created.scalar(
            select(func.count())
            .select_from(DocumentChunk)
            .where(DocumentChunk.course_id == subject.id)
        )
        assert chunks > 0


def test_enrollments_cover_every_state(created):
    assert status(created, "ana", "Cálculo I") == "approved"
    assert status(created, "ana", "Física I") == "approved"
    assert status(created, "luis", "Cálculo I") == "approved"
    assert status(created, "luis", "Programación I") == "pending"
    assert status(created, "maria", "Física I") == "approved"
    assert status(created, "maria", "Cálculo I") == "rejected"
    assert status(created, "maria", "Programación I") == "pending"


def test_risk_shows_a_green_and_a_red_student_in_calculus(created):
    now = datetime.now(UTC)
    risks = {
        a.name: compute_risk(a, now).risk_level
        for a in load_activity(created, course(created, "Cálculo I").id, now)
    }

    assert risks[user(created, "ana").name] == "green"
    assert risks[user(created, "luis").name] == "red"
    assert user(created, "maria").name not in risks  # rejected: not part of the class


def test_physics_has_a_yellow_student(created):
    now = datetime.now(UTC)
    risks = {
        a.name: compute_risk(a, now).risk_level
        for a in load_activity(created, course(created, "Física I").id, now)
    }

    assert risks[user(created, "maria").name] == "yellow"


def test_calculus_topics_show_group_confusion_and_missing_material(created):
    stats = compute_topics(
        load_topic_questions(created, course(created, "Cálculo I").id, datetime.now(UTC))
    )
    by_topic = {s.topic: s for s in stats}

    assert by_topic["Derivadas"].confusion_alert is True
    assert OTHER_TOPIC in by_topic and by_topic[OTHER_TOPIC].recommendation


def test_luis_has_an_open_help_request_assigned_to_the_teacher(created):
    tickets = created.scalars(select(SupportTicket)).all()

    assert len(tickets) == 1
    assert tickets[0].student_id == user(created, "luis").id
    assert tickets[0].teacher_id == user(created, "teacher").id
    assert tickets[0].status == "open"


def test_running_it_again_creates_nothing_new(created, llm):
    before = {
        m: count(created, m) for m in (User, Course, Enrollment, Document, Message, StudentEvent)
    }

    ensure_test_accounts(created, PASSWORD, llm)

    assert {m: count(created, m) for m in before} == before


def test_running_it_again_updates_the_password(created, llm):
    ensure_test_accounts(created, "otra-clave-de-prueba", llm)

    assert verify_password("otra-clave-de-prueba", user(created, "ana").password_hash)


def test_a_short_password_is_refused(session, llm):
    with pytest.raises(ValueError, match="8"):
        ensure_test_accounts(session, "corta", llm)


def test_removing_deletes_only_the_test_data(created, make_user):
    real = make_user("real-student")

    remove_test_accounts(created)

    assert all(user(created, k) is None for k in EMAILS)
    assert created.scalars(select(Course).where(Course.name == "Física I")).all() == []
    assert created.get(User, real.id) is not None
    assert count(created, SupportTicket) == 0


def test_nothing_says_demo(created):
    texts = [c.name for c in created.scalars(select(Course)).all()]
    texts += [f"{u.name} {u.email}" for u in created.scalars(select(User)).all()]
    texts += [d.title or "" for d in created.scalars(select(Document)).all()]

    assert not any("demo" in t.lower() for t in texts)
