"""Course-level access checks shared by the teacher-only endpoints."""

from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.db.models import Course, Enrollment, User


def course_for_teacher(session: Session, user: User, course_id: str) -> Course:
    """The subject, if it exists and `user` is its teacher. 404 and 403 otherwise."""
    course = session.get(Course, course_id)
    if course is None:
        raise ApiError(404, "not_found", "La materia no existe.")
    if course.teacher_id != user.id:
        raise ApiError(403, "forbidden", "No eres el docente de esta materia.")
    return course


def course_for_student(session: Session, user: User, course_id: str) -> Course:
    """The subject, if `user` is a student whose request its teacher approved.

    404 unknown subject; 403 `enrollment_pending` while the teacher has not decided, 403
    `not_enrolled` without a request or after a rejection, 403 `forbidden` for teachers.
    """
    course = session.get(Course, course_id)
    if course is None:
        raise ApiError(404, "not_found", "La materia no existe.")
    if user.role != "student":
        raise ApiError(403, "forbidden", "El tutor es para los estudiantes de la materia.")
    enrollment = session.get(Enrollment, (course_id, user.id))
    if enrollment is not None and enrollment.status == "pending":
        raise ApiError(
            403,
            "enrollment_pending",
            "Tu solicitud a esta materia está pendiente de aprobación del docente.",
        )
    if enrollment is None or enrollment.status != "approved":
        raise ApiError(403, "not_enrolled", "No estás inscrito en esta materia.")
    return course
