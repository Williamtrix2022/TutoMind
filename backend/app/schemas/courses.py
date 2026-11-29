from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class EnrollmentStatus(StrEnum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class Course(BaseModel):
    """A subject as seen by whoever asks: counts and join code only for its teacher,
    `enrollment_status` only for a student."""

    id: str
    name: str
    teacher_name: str
    created_at: datetime
    join_code: str | None = None
    student_count: int | None = Field(default=None, ge=0)
    pending_count: int | None = Field(default=None, ge=0)
    document_count: int | None = Field(default=None, ge=0)
    enrollment_status: EnrollmentStatus | None = None


class CourseListResponse(BaseModel):
    courses: list[Course]


class CourseCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class CourseUpdateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class JoinCourseRequest(BaseModel):
    join_code: str = Field(min_length=4, max_length=16)


class Enrollment(BaseModel):
    course_id: str
    student_id: str
    name: str
    email: EmailStr
    status: EnrollmentStatus
    requested_at: datetime
    decided_at: datetime | None = None


class EnrollmentListResponse(BaseModel):
    course_id: str
    enrollments: list[Enrollment]


class EnrollmentDecision(BaseModel):
    status: Literal["approved", "rejected"]
