"""0006 turns "the teacher is enrolled" into "the teacher owns the subject" without losing data."""

import re

import pytest
from alembic import command
from sqlalchemy import text

from tests.db_fixtures import alembic_config

LEGACY = """
INSERT INTO users (id, name, email, password_hash, role) VALUES
  ('lt1', 'Profe', 'lt1@x.edu', 'h', 'teacher'),
  ('ls1', 'Ana', 'ls1@x.edu', 'h', 'student'),
  ('ls2', 'Luis', 'ls2@x.edu', 'h', 'student');
INSERT INTO courses (id, name) VALUES
  ('legacy', 'Cálculo'), ('12345', 'Moodle'), ('orphan', 'Sin docente');
INSERT INTO enrollments (course_id, user_id) VALUES
  ('legacy', 'lt1'), ('legacy', 'ls1'), ('legacy', 'ls2'), ('12345', 'lt1'), ('orphan', 'ls1');
INSERT INTO conversations (id, course_id, student_id) VALUES ('lconv', 'legacy', 'ls1');
INSERT INTO support_tickets (id, course_id, student_id, conversation_id, reason)
  VALUES ('ltk', 'legacy', 'ls1', 'lconv', 'student_requested');
"""
CLEANUP = """
DELETE FROM courses WHERE id IN ('legacy', '12345', 'orphan');
DELETE FROM users WHERE id IN ('lt1', 'ls1', 'ls2');
"""


@pytest.fixture
def at_0005(engine, database_url):
    config = alembic_config(database_url)
    command.downgrade(config, "0005")
    with engine.begin() as connection:
        for statement in filter(str.strip, LEGACY.split(";")):
            connection.execute(text(statement))
    try:
        yield config
    finally:
        command.upgrade(config, "head")
        with engine.begin() as connection:
            for statement in filter(str.strip, CLEANUP.split(";")):
                connection.execute(text(statement))


def rows(engine, sql):
    with engine.connect() as connection:
        return connection.execute(text(sql)).all()


def test_upgrade_moves_the_teacher_from_enrollments_to_owner(engine, at_0005):
    command.upgrade(at_0005, "0006")

    owners = dict(
        rows(engine, "SELECT id, teacher_id FROM courses WHERE id IN ('legacy','12345','orphan')")
    )
    assert owners == {"legacy": "lt1", "12345": "lt1", "orphan": None}
    enrolled = rows(
        engine,
        "SELECT course_id, user_id, status FROM enrollments "
        "WHERE course_id='legacy' ORDER BY user_id",
    )
    assert enrolled == [("legacy", "ls1", "approved"), ("legacy", "ls2", "approved")]


def test_upgrade_assigns_existing_tickets_to_the_subject_teacher(engine, at_0005):
    command.upgrade(at_0005, "0006")

    assert rows(engine, "SELECT teacher_id FROM support_tickets WHERE id='ltk'") == [("lt1",)]


def test_upgrade_gives_every_subject_a_unique_readable_code(engine, at_0005):
    command.upgrade(at_0005, "0006")

    codes = [
        r[0]
        for r in rows(
            engine, "SELECT join_code FROM courses WHERE id IN ('legacy','12345','orphan')"
        )
    ]
    assert len(set(codes)) == 3
    assert all(re.fullmatch(r"[A-HJ-NP-Z2-9]{8}", code) for code in codes)


def test_numeric_ids_are_kept_as_the_moodle_course_id(engine, at_0005):
    command.upgrade(at_0005, "0006")

    moodle = dict(
        rows(engine, "SELECT id, moodle_course_id FROM courses WHERE id IN ('legacy','12345')")
    )
    assert moodle == {"legacy": None, "12345": "12345"}


def test_downgrade_restores_the_teacher_enrollment(engine, at_0005):
    command.upgrade(at_0005, "0006")

    command.downgrade(at_0005, "0005")

    enrolled = rows(
        engine, "SELECT user_id FROM enrollments WHERE course_id='legacy' ORDER BY user_id"
    )
    assert enrolled == [("ls1",), ("ls2",), ("lt1",)]
