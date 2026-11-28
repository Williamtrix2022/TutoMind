"""Course-level access checks shared by the teacher-only endpoints."""

from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.db.models import Course, User


def course_for_teacher(session: Session, user: User, course_id: str) -> Course:
    """The subject, if it exists and `user` is its teacher. 404 and 403 otherwise."""
    course = session.get(Course, course_id)
    if course is None:
        raise ApiError(404, "not_found", "La materia no existe.")
    if course.teacher_id != user.id:
        raise ApiError(403, "forbidden", "No eres el docente de esta materia.")
    return course
