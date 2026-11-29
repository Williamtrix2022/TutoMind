"""Subjects (courses): creation, join codes and how each role sees them."""

import re

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.db.models import Course, Document, Enrollment, User, generate_join_code
from app.schemas import Course as CourseView
from app.schemas import EnrollmentStatus

_CODE_ATTEMPTS = 5


def normalize_join_code(raw: str) -> str:
    """Codes are typed by hand: ignore spaces, dashes and case."""
    return re.sub(r"[\s-]", "", raw).upper()


def clean_name(raw: str) -> str:
    name = raw.strip()
    if not name:
        raise ApiError(422, "invalid_request", "El nombre de la materia no puede estar vacío.")
    return name


def _with_fresh_code(session: Session, course: Course) -> Course:
    """Assign a code that no other subject uses. A collision is astronomically rare but possible.

    The change and the flush happen inside the savepoint: `begin_nested()` flushes whatever is
    already pending *before* opening it, so a colliding write made outside would poison the whole
    transaction instead of being retried.
    """
    for _ in range(_CODE_ATTEMPTS):
        try:
            with session.begin_nested():
                course.join_code = generate_join_code()
                session.add(course)
                session.flush()
            return course
        except IntegrityError:
            continue
    raise ApiError(500, "internal_error", "No se pudo generar un código de inscripción.")


def create_course(session: Session, teacher: User, name: str) -> Course:
    course = Course(name=clean_name(name), teacher_id=teacher.id)
    return _with_fresh_code(session, course)


def regenerate_join_code(session: Session, course: Course) -> Course:
    return _with_fresh_code(session, course)


def _counts(session: Session, course_ids: list[str]) -> dict[str, dict[str, int]]:
    counts = {cid: {"approved": 0, "pending": 0, "documents": 0} for cid in course_ids}
    if not course_ids:
        return counts
    for course_id, status, total in session.execute(
        select(Enrollment.course_id, Enrollment.status, func.count())
        .where(Enrollment.course_id.in_(course_ids))
        .group_by(Enrollment.course_id, Enrollment.status)
    ):
        if status in ("approved", "pending"):
            counts[course_id][status] = total
    for course_id, total in session.execute(
        select(Document.course_id, func.count())
        .where(Document.course_id.in_(course_ids))
        .group_by(Document.course_id)
    ):
        counts[course_id]["documents"] = total
    return counts


def teacher_views(session: Session, teacher: User, courses: list[Course]) -> list[CourseView]:
    counts = _counts(session, [c.id for c in courses])
    return [
        CourseView(
            id=c.id,
            name=c.name,
            teacher_name=teacher.name,
            created_at=c.created_at,
            join_code=c.join_code,
            student_count=counts[c.id]["approved"],
            pending_count=counts[c.id]["pending"],
            document_count=counts[c.id]["documents"],
        )
        for c in courses
    ]


def teacher_courses(session: Session, teacher: User) -> list[CourseView]:
    courses = session.scalars(
        select(Course).where(Course.teacher_id == teacher.id).order_by(Course.name, Course.id)
    ).all()
    return teacher_views(session, teacher, list(courses))


def student_courses(session: Session, student: User) -> list[CourseView]:
    rows = session.execute(
        select(Course, Enrollment.status, User.name)
        .join(Enrollment, Enrollment.course_id == Course.id)
        .outerjoin(User, User.id == Course.teacher_id)
        .where(Enrollment.user_id == student.id)
        .order_by(Course.name, Course.id)
    ).all()
    return [
        CourseView(
            id=course.id,
            name=course.name,
            teacher_name=teacher_name or "Sin docente",
            created_at=course.created_at,
            enrollment_status=EnrollmentStatus(status),
        )
        for course, status, teacher_name in rows
    ]
