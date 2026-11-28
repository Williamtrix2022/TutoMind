"""Joining a subject: the student asks with the subject's code, its teacher approves or rejects."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import case, select
from sqlalchemy.orm import Session

from app.api.access import course_for_teacher
from app.api.deps import require_role
from app.core.errors import ApiError
from app.db.models import Course, User
from app.db.models import Enrollment as EnrollmentRow
from app.db.session import get_session
from app.schemas import Course as CourseView
from app.schemas import (
    Enrollment,
    EnrollmentDecision,
    EnrollmentListResponse,
    EnrollmentStatus,
    ErrorResponse,
    JoinCourseRequest,
)
from app.services.courses import normalize_join_code

router = APIRouter(prefix="/api/v1", tags=["enrollments"])

_ERR = {"model": ErrorResponse}


def _view(row: EnrollmentRow, student: User) -> Enrollment:
    return Enrollment(
        course_id=row.course_id,
        student_id=student.id,
        name=student.name,
        email=student.email,
        status=EnrollmentStatus(row.status),
        requested_at=row.requested_at,
        decided_at=row.decided_at,
    )


@router.post(
    "/enrollments",
    operation_id="requestEnrollment",
    summary="Pedir unirse a una materia con su código",
    status_code=201,
    response_model=CourseView,
    responses={401: _ERR, 403: _ERR, 404: _ERR, 409: _ERR, 422: _ERR},
)
def request_enrollment(
    body: JoinCourseRequest,
    user: User = Depends(require_role("student")),
    session: Session = Depends(get_session),
) -> CourseView:
    course = session.scalar(
        select(Course).where(Course.join_code == normalize_join_code(body.join_code))
    )
    # A subject nobody owns could never be approved: treat it as not joinable.
    if course is None or course.teacher_id is None:
        raise ApiError(404, "invalid_join_code", "No existe una materia con ese código.")

    now = datetime.now(UTC)
    row = session.get(EnrollmentRow, (course.id, user.id))
    if row is None:
        row = EnrollmentRow(
            course_id=course.id, user_id=user.id, status="pending", requested_at=now
        )
        session.add(row)
    elif row.status == "pending":
        raise ApiError(
            409, "already_requested", "Ya pediste unirte; espera la respuesta del docente."
        )
    elif row.status == "approved":
        raise ApiError(409, "already_enrolled", "Ya estás inscrito en esta materia.")
    else:  # rejected: asking again is allowed (perhaps it was a mistake)
        row.status, row.requested_at, row.decided_at = "pending", now, None
    session.commit()

    teacher = session.get(User, course.teacher_id)
    return CourseView(
        id=course.id,
        name=course.name,
        teacher_name=teacher.name if teacher else "Sin docente",
        created_at=course.created_at,
        enrollment_status=EnrollmentStatus.pending,
    )


@router.get(
    "/courses/{course_id}/enrollments",
    operation_id="listCourseEnrollments",
    summary="Estudiantes y solicitudes de una materia",
    response_model=EnrollmentListResponse,
    responses={401: _ERR, 403: _ERR, 404: _ERR, 422: _ERR},
)
def list_enrollments(
    course_id: str,
    status: EnrollmentStatus | None = None,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> EnrollmentListResponse:
    course_for_teacher(session, user, course_id)
    query = (
        select(EnrollmentRow, User)
        .join(User, User.id == EnrollmentRow.user_id)
        .where(EnrollmentRow.course_id == course_id)
        .order_by(
            case((EnrollmentRow.status == "pending", 0), else_=1),
            EnrollmentRow.requested_at.desc(),
            User.name,
        )
    )
    if status is not None:
        query = query.where(EnrollmentRow.status == status.value)
    rows = session.execute(query).all()
    return EnrollmentListResponse(
        course_id=course_id, enrollments=[_view(row, student) for row, student in rows]
    )


@router.patch(
    "/courses/{course_id}/enrollments/{student_id}",
    operation_id="decideEnrollment",
    summary="Aprobar o rechazar a un estudiante",
    response_model=Enrollment,
    responses={401: _ERR, 403: _ERR, 404: _ERR, 422: _ERR},
)
def decide_enrollment(
    course_id: str,
    student_id: str,
    body: EnrollmentDecision,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> Enrollment:
    course_for_teacher(session, user, course_id)
    row = session.get(EnrollmentRow, (course_id, student_id))
    if row is None:
        raise ApiError(404, "not_found", "Ese estudiante no pidió unirse a esta materia.")
    row.status = body.status
    row.decided_at = datetime.now(UTC)
    session.commit()
    return _view(row, session.get(User, student_id))
