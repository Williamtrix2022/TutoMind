import pytest
from pydantic import TypeAdapter
from sqlalchemy import select

from app.db.models import Course, Enrollment
from app.schemas import Course as CourseSchema
from app.schemas import EnrollmentListResponse

JOIN = "/api/v1/enrollments"


@pytest.fixture
def teacher(make_user):
    return make_user("t1", role="teacher")


@pytest.fixture
def other_teacher(teacher, make_user):  # created after `teacher`, so it owns nothing
    return make_user("t2", role="teacher")


@pytest.fixture
def subject(session, teacher):
    course = Course(id="m1", name="Álgebra", teacher_id=teacher.id, join_code="ABCD2345")
    session.add(course)
    session.flush()
    return course


@pytest.fixture
def newcomer(session, make_user):
    """A student with no enrollment in `m1` (make_user only enrolls in c1)."""
    return make_user("s5")


def join(api, headers, code="ABCD2345"):
    return api.post(JOIN, json={"join_code": code}, headers=headers)


def enrollments(api, headers, course="m1", **params):
    return api.get(f"/api/v1/courses/{course}/enrollments", headers=headers, params=params)


def decide(api, headers, status, student="s5", course="m1"):
    return api.patch(
        f"/api/v1/courses/{course}/enrollments/{student}", json={"status": status}, headers=headers
    )


def status_of(session, student="s5", course="m1"):
    session.expire_all()
    enrollment = session.get(Enrollment, (course, student))
    return enrollment.status if enrollment else None


class TestRequest:
    def test_a_student_asks_to_join_and_waits_for_the_teacher(
        self, api, session, subject, newcomer, auth
    ):
        response = join(api, auth(newcomer))

        assert response.status_code == 201
        body = response.json()
        TypeAdapter(CourseSchema).validate_python(body)
        assert (body["id"], body["enrollment_status"], body["teacher_name"]) == (
            "m1", "pending", "Usuario t1",
        )  # fmt: skip
        assert body["join_code"] is None  # the student never sees teacher data
        assert status_of(session) == "pending"

    @pytest.mark.parametrize("typed", ["abcd2345", "ABCD-2345", " abcd 2345 "])
    def test_the_code_tolerates_case_spaces_and_dashes(self, api, subject, newcomer, auth, typed):
        assert join(api, auth(newcomer), typed).status_code == 201

    def test_the_subject_appears_as_pending_in_my_subjects(self, api, subject, newcomer, auth):
        join(api, auth(newcomer))

        courses = api.get("/api/v1/courses", headers=auth(newcomer)).json()["courses"]

        assert {c["id"]: c["enrollment_status"] for c in courses}["m1"] == "pending"

    def test_an_unknown_code_is_404(self, api, subject, newcomer, auth):
        response = join(api, auth(newcomer), "ZZZZ9999")

        assert response.status_code == 404
        assert response.json()["code"] == "invalid_join_code"

    def test_teachers_cannot_join_subjects(self, api, subject, other_teacher, auth):
        assert join(api, auth(other_teacher)).status_code == 403

    def test_asking_twice_while_pending_is_409(self, api, subject, newcomer, auth):
        join(api, auth(newcomer))

        response = join(api, auth(newcomer))

        assert response.status_code == 409
        assert response.json()["code"] == "already_requested"

    def test_asking_again_when_already_approved_is_409(self, api, subject, newcomer, auth, teacher):
        join(api, auth(newcomer))
        decide(api, auth(teacher), "approved")

        response = join(api, auth(newcomer))

        assert response.status_code == 409
        assert response.json()["code"] == "already_enrolled"

    def test_after_a_rejection_the_student_can_ask_again(
        self, api, session, subject, newcomer, auth, teacher
    ):
        join(api, auth(newcomer))
        decide(api, auth(teacher), "rejected")

        assert join(api, auth(newcomer)).status_code == 201
        assert status_of(session) == "pending"

    def test_a_subject_without_teacher_cannot_be_joined(self, api, session, newcomer, auth):
        session.add(Course(id="orphan", name="Sin docente", join_code="QRST6789"))
        session.flush()

        assert join(api, auth(newcomer), "QRST6789").status_code == 404

    def test_no_token_is_401(self, api, subject):
        assert join(api, {}).status_code == 401


class TestTeacherReview:
    def test_the_teacher_sees_the_requests_pending_first(
        self, api, session, subject, make_user, auth, teacher
    ):
        for student_id, status in [("s6", "approved"), ("s7", "pending"), ("s8", "rejected")]:
            make_user(student_id)
            session.add(Enrollment(course_id="m1", user_id=student_id, status=status))
        session.flush()

        response = enrollments(api, auth(teacher))

        assert response.status_code == 200
        body = response.json()
        TypeAdapter(EnrollmentListResponse).validate_python(body)
        assert body["enrollments"][0]["status"] == "pending"
        assert {e["student_id"] for e in body["enrollments"]} == {"s6", "s7", "s8"}
        assert body["enrollments"][0]["email"] == "s7@tutomind.demo"

    def test_the_list_can_be_filtered_by_status(
        self, api, session, subject, make_user, auth, teacher
    ):
        for student_id, status in [("s6", "approved"), ("s7", "pending")]:
            make_user(student_id)
            session.add(Enrollment(course_id="m1", user_id=student_id, status=status))
        session.flush()

        body = enrollments(api, auth(teacher), status="pending").json()

        assert [e["student_id"] for e in body["enrollments"]] == ["s7"]

    def test_approving_grants_access_and_records_when(
        self, api, session, subject, newcomer, auth, teacher
    ):
        join(api, auth(newcomer))

        response = decide(api, auth(teacher), "approved")

        assert response.status_code == 200
        assert response.json()["status"] == "approved"
        assert response.json()["decided_at"] is not None
        assert status_of(session) == "approved"

    def test_rejecting_an_approved_student_revokes_access(
        self, api, session, subject, newcomer, auth, teacher
    ):
        join(api, auth(newcomer))
        decide(api, auth(teacher), "approved")

        assert decide(api, auth(teacher), "rejected").json()["status"] == "rejected"

    def test_pending_is_not_a_decision(self, api, subject, newcomer, auth, teacher):
        join(api, auth(newcomer))

        assert decide(api, auth(teacher), "pending").status_code == 422

    def test_deciding_on_someone_who_never_asked_is_404(
        self, api, subject, newcomer, auth, teacher
    ):
        assert decide(api, auth(teacher), "approved").status_code == 404

    def test_another_teacher_cannot_see_or_decide(
        self, api, subject, newcomer, auth, other_teacher
    ):
        join(api, auth(newcomer))

        assert enrollments(api, auth(other_teacher)).status_code == 403
        assert decide(api, auth(other_teacher), "approved").status_code == 403

    def test_students_cannot_review_requests(self, api, subject, newcomer, auth):
        join(api, auth(newcomer))

        assert enrollments(api, auth(newcomer)).status_code == 403
        assert decide(api, auth(newcomer), "approved").status_code == 403

    def test_an_unknown_subject_is_404(self, api, teacher, auth):
        assert enrollments(api, auth(teacher), course="nope").status_code == 404


class TestTutorGate:
    """Students can register, but use the tutor only in subjects where a teacher approved them."""

    URL = "/api/v1/tutor/chat/stream"

    def chat(self, api, headers, course="m1"):
        body = {
            "course_id": course,
            "student_level": "basic",
            "messages": [{"role": "user", "content": "hola"}],
        }
        return api.post(self.URL, json=body, headers=headers)

    def test_a_pending_student_cannot_use_the_tutor(self, api, subject, newcomer, auth):
        join(api, auth(newcomer))

        response = self.chat(api, auth(newcomer))

        assert response.status_code == 403
        assert response.json()["code"] == "enrollment_pending"

    def test_a_student_who_never_asked_cannot_use_it(self, api, subject, newcomer, auth):
        response = self.chat(api, auth(newcomer))

        assert response.status_code == 403
        assert response.json()["code"] == "not_enrolled"

    def test_a_rejected_student_cannot_use_it(self, api, subject, newcomer, auth, teacher):
        join(api, auth(newcomer))
        decide(api, auth(teacher), "rejected")

        assert self.chat(api, auth(newcomer)).json()["code"] == "not_enrolled"

    def test_once_approved_the_tutor_answers(self, api, subject, newcomer, auth, teacher):
        join(api, auth(newcomer))
        decide(api, auth(teacher), "approved")

        assert self.chat(api, auth(newcomer)).status_code == 200

    def test_approval_in_one_subject_does_not_open_another(
        self, api, session, subject, newcomer, auth, teacher
    ):
        session.add(Course(id="m2", name="Física", teacher_id="t1", join_code="FFFF2222"))
        session.flush()
        join(api, auth(newcomer))
        decide(api, auth(teacher), "approved")

        assert self.chat(api, auth(newcomer), course="m2").json()["code"] == "not_enrolled"

    def test_teachers_do_not_use_the_tutor(self, api, subject, teacher, auth):
        response = self.chat(api, auth(teacher))

        assert response.status_code == 403


class TestOnlyApprovedStudentsCount:
    def test_the_risk_dashboard_lists_only_approved_students(
        self, api, session, subject, make_user, auth, teacher
    ):
        for student_id, status in [("s6", "approved"), ("s7", "pending"), ("s8", "rejected")]:
            make_user(student_id)
            session.add(Enrollment(course_id="m1", user_id=student_id, status=status))
        session.flush()

        students = api.get("/api/v1/analytics/courses/m1/risk", headers=auth(teacher)).json()

        assert [s["student_id"] for s in students["students"]] == ["s6"]
        assert sum(students["summary"].values()) == 1

    def test_the_subject_counts_only_approved_students(
        self, api, session, subject, make_user, auth, teacher
    ):
        make_user("s6")
        make_user("s7")
        session.add(Enrollment(course_id="m1", user_id="s6", status="approved"))
        session.add(Enrollment(course_id="m1", user_id="s7", status="pending"))
        session.flush()

        mine = {
            c["id"]: c for c in api.get("/api/v1/courses", headers=auth(teacher)).json()["courses"]
        }

        assert (mine["m1"]["student_count"], mine["m1"]["pending_count"]) == (1, 1)


def test_no_enrollment_rows_are_created_for_teachers(session, subject, newcomer):
    assert session.scalars(select(Enrollment).where(Enrollment.user_id == "t1")).all() == []
