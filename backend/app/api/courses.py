from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.access import course_for_teacher
from app.api.deps import get_current_user, require_role
from app.db.models import User
from app.db.session import get_session
from app.schemas import (
    Course,
    CourseCreateRequest,
    CourseListResponse,
    CourseUpdateRequest,
    ErrorResponse,
)
from app.services.courses import (
    clean_name,
    create_course,
    regenerate_join_code,
    student_courses,
    teacher_courses,
    teacher_views,
)

router = APIRouter(prefix="/api/v1/courses", tags=["courses"])

_ERR = {"model": ErrorResponse}


@router.get(
    "",
    operation_id="listMyCourses",
    summary="Mis materias",
    response_model=CourseListResponse,
    responses={401: _ERR},
)
def list_my_courses(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> CourseListResponse:
    if user.role == "teacher":
        return CourseListResponse(courses=teacher_courses(session, user))
    return CourseListResponse(courses=student_courses(session, user))


@router.post(
    "",
    operation_id="createCourse",
    summary="Crear una materia",
    status_code=201,
    response_model=Course,
    responses={401: _ERR, 403: _ERR, 422: _ERR},
)
def create(
    body: CourseCreateRequest,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> Course:
    course = create_course(session, user, body.name)
    session.commit()
    return teacher_views(session, user, [course])[0]


@router.patch(
    "/{course_id}",
    operation_id="updateCourse",
    summary="Renombrar una materia",
    response_model=Course,
    responses={401: _ERR, 403: _ERR, 404: _ERR, 422: _ERR},
)
def update(
    course_id: str,
    body: CourseUpdateRequest,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> Course:
    course = course_for_teacher(session, user, course_id)
    course.name = clean_name(body.name)
    session.commit()
    return teacher_views(session, user, [course])[0]


@router.post(
    "/{course_id}/join-code",
    operation_id="regenerateJoinCode",
    summary="Generar un código de inscripción nuevo",
    response_model=Course,
    responses={401: _ERR, 403: _ERR, 404: _ERR},
)
def new_join_code(
    course_id: str,
    user: User = Depends(require_role("teacher")),
    session: Session = Depends(get_session),
) -> Course:
    course = course_for_teacher(session, user, course_id)
    regenerate_join_code(session, course)
    session.commit()
    return teacher_views(session, user, [course])[0]
