import re

import pytest
from pydantic import TypeAdapter
from sqlalchemy import select

from app.db.models import Course, Document, DocumentChunk, Enrollment
from app.schemas import Course as CourseSchema
from app.schemas import CourseListResponse

JOIN_CODE = re.compile(r"^[A-HJ-NP-Z2-9]{8}$")  # no 0/O/1/I: easy to dictate in class


@pytest.fixture
def teacher(make_user):
    return make_user("t1", role="teacher")


@pytest.fixture
def other_teacher(make_user):
    return make_user("t2", role="teacher")


def create(api, headers, name="Cálculo I"):
    return api.post("/api/v1/courses", json={"name": name}, headers=headers)


def my_courses(api, headers):
    return api.get("/api/v1/courses", headers=headers).json()["courses"]


class TestCreate:
    def test_a_teacher_creates_a_subject_and_owns_it(self, api, session, teacher, auth):
        response = create(api, auth(teacher))

        assert response.status_code == 201
        body = response.json()
        TypeAdapter(CourseSchema).validate_python(body)
        assert body["name"] == "Cálculo I"
        assert body["teacher_name"] == "Usuario t1"
        assert JOIN_CODE.match(body["join_code"])
        assert (body["student_count"], body["pending_count"], body["document_count"]) == (0, 0, 0)
        assert session.get(Course, body["id"]).teacher_id == "t1"

    def test_codes_are_unique_between_subjects(self, api, teacher, auth):
        codes = {create(api, auth(teacher), name=f"M{i}").json()["join_code"] for i in range(5)}

        assert len(codes) == 5

    def test_students_cannot_create_subjects(self, api, make_user, auth):
        assert create(api, auth(make_user("s1"))).status_code == 403

    @pytest.mark.parametrize("name", ["", "   ", "x" * 121])
    def test_invalid_names_are_422(self, api, teacher, auth, name):
        assert create(api, auth(teacher), name=name).status_code == 422

    def test_the_name_is_trimmed(self, api, teacher, auth):
        assert create(api, auth(teacher), name="  Física  ").json()["name"] == "Física"

    def test_no_token_is_401(self, api):
        assert create(api, {}).status_code == 401


class TestList:
    def test_a_teacher_sees_only_their_subjects_with_counts(
        self, api, session, teacher, other_teacher, make_user, auth
    ):
        mine = create(api, auth(teacher), name="Álgebra").json()
        create(api, auth(other_teacher), name="Química")
        for student_id, status in [("s1", "approved"), ("s2", "approved"), ("s3", "pending")]:
            make_user(student_id)
            session.add(Enrollment(course_id=mine["id"], user_id=student_id, status=status))
        session.add(
            Document(
                course_id=mine["id"], filename="a.pdf", mime_type="application/pdf",
                size_bytes=1, status="indexed",
            )
        )  # fmt: skip
        session.flush()

        courses = {c["name"]: c for c in my_courses(api, auth(teacher))}

        assert "Química" not in courses
        algebra = courses["Álgebra"]
        assert (algebra["student_count"], algebra["pending_count"], algebra["document_count"]) == (
            2, 1, 1,
        )  # fmt: skip
        assert algebra["enrollment_status"] is None

    def test_a_student_sees_their_subjects_with_the_status_and_no_teacher_data(
        self, api, session, teacher, other_teacher, make_user, auth
    ):
        algebra = create(api, auth(teacher), name="Álgebra").json()
        chemistry = create(api, auth(other_teacher), name="Química").json()
        create(api, auth(other_teacher), name="Biología")  # not requested
        student = make_user("s9")
        session.add(Enrollment(course_id=algebra["id"], user_id="s9", status="approved"))
        session.add(Enrollment(course_id=chemistry["id"], user_id="s9", status="pending"))
        session.flush()

        body = api.get("/api/v1/courses", headers=auth(student)).json()

        TypeAdapter(CourseListResponse).validate_python(body)
        courses = {c["name"]: c for c in body["courses"]}
        # make_user also enrolls every student in c1; what matters is what is and is not there.
        assert {"Álgebra", "Química"} <= set(courses)
        assert "Biología" not in courses
        assert courses["Álgebra"]["enrollment_status"] == "approved"
        assert courses["Química"]["enrollment_status"] == "pending"
        assert courses["Química"]["teacher_name"] == "Usuario t2"
        assert all(c["join_code"] is None and c["student_count"] is None for c in body["courses"])

    def test_a_teacher_without_subjects_gets_an_empty_list(self, api, teacher, other_teacher, auth):
        # `teacher` was created first, so it owns c1; `other_teacher` owns nothing.
        assert my_courses(api, auth(other_teacher)) == []


class TestManage:
    def test_the_owner_renames_the_subject(self, api, teacher, auth):
        course = create(api, auth(teacher)).json()

        response = api.patch(
            f"/api/v1/courses/{course['id']}", json={"name": "Cálculo II"}, headers=auth(teacher)
        )

        assert response.status_code == 200 and response.json()["name"] == "Cálculo II"

    def test_regenerating_the_code_replaces_the_old_one(self, api, teacher, auth):
        course = create(api, auth(teacher)).json()

        response = api.post(f"/api/v1/courses/{course['id']}/join-code", headers=auth(teacher))

        assert response.status_code == 200
        assert JOIN_CODE.match(response.json()["join_code"])
        assert response.json()["join_code"] != course["join_code"]

    @pytest.mark.parametrize(
        ("method", "suffix", "body"),
        [("patch", "", {"name": "X"}), ("post", "/join-code", None)],
    )
    def test_another_teacher_cannot_manage_it(
        self, api, teacher, other_teacher, auth, method, suffix, body
    ):
        course = create(api, auth(teacher)).json()

        response = getattr(api, method)(
            f"/api/v1/courses/{course['id']}{suffix}", headers=auth(other_teacher), json=body
        )

        assert response.status_code == 403

    def test_unknown_subject_is_404(self, api, teacher, auth):
        response = api.patch("/api/v1/courses/nope", json={"name": "X"}, headers=auth(teacher))

        assert response.status_code == 404


class TestDocumentsOfASubject:
    @pytest.fixture
    def doc(self, session, teacher):
        session.add(
            Document(
                id="d1", course_id="c1", filename="a.pdf", mime_type="application/pdf",
                size_bytes=1, status="indexed",
            )
        )  # fmt: skip
        session.flush()
        session.add(
            DocumentChunk(
                document_id="d1", course_id="c1", chunk_index=0, content="x", embedding=[1.0] * 1024
            )
        )
        session.flush()

    def test_the_owner_deletes_a_document_and_the_tutor_stops_using_it(
        self, api, session, teacher, auth, doc
    ):
        response = api.delete("/api/v1/courses/c1/documents/d1", headers=auth(teacher))

        assert response.status_code == 204
        session.expire_all()
        assert session.get(Document, "d1") is None
        assert session.scalars(select(DocumentChunk)).all() == []

    def test_another_teacher_cannot_delete_it(self, api, teacher, other_teacher, auth, doc):
        assert (
            api.delete("/api/v1/courses/c1/documents/d1", headers=auth(other_teacher)).status_code
            == 403
        )

    def test_a_document_of_another_subject_is_404(self, api, session, teacher, auth, doc):
        session.add(Course(id="c2", name="Otra", teacher_id="t1"))
        session.flush()

        assert (
            api.delete("/api/v1/courses/c2/documents/d1", headers=auth(teacher)).status_code == 404
        )

    def test_an_unknown_document_is_404(self, api, teacher, auth):
        assert (
            api.delete("/api/v1/courses/c1/documents/nope", headers=auth(teacher)).status_code
            == 404
        )


class TestOwnershipEverywhere:
    """Every teacher-only endpoint now checks ownership, not membership."""

    @pytest.mark.parametrize(
        "path",
        [
            "/api/v1/courses/c1/documents",
            "/api/v1/analytics/courses/c1/risk",
            "/api/v1/analytics/courses/c1/topics",
        ],
    )
    def test_only_the_owner_can_read_the_subject(self, api, teacher, other_teacher, auth, path):
        assert api.get(path, headers=auth(teacher)).status_code == 200
        assert api.get(path, headers=auth(other_teacher)).status_code == 403


class TestCodeCollision:
    """Two subjects can never share a code, even if the random generator repeats one."""

    @pytest.fixture
    def repeats_once(self, monkeypatch):
        import app.services.courses as courses_module

        codes = iter(["TAKEN222", "FRESH333", "FRESH444"])
        monkeypatch.setattr(courses_module, "generate_join_code", lambda: next(codes))

    def test_creating_retries_with_another_code(self, api, session, teacher, auth, repeats_once):
        session.add(Course(id="other", name="Otra", teacher_id="t1", join_code="TAKEN222"))
        session.flush()

        response = create(api, auth(teacher))

        assert response.status_code == 201
        assert response.json()["join_code"] == "FRESH333"

    def test_regenerating_retries_with_another_code(self, api, session, teacher, auth, monkeypatch):
        import app.services.courses as courses_module

        session.add(Course(id="other", name="Otra", teacher_id="t1", join_code="TAKEN222"))
        session.flush()
        course = create(api, auth(teacher)).json()
        codes = iter(["TAKEN222", "FRESH555"])
        monkeypatch.setattr(courses_module, "generate_join_code", lambda: next(codes))

        response = api.post(f"/api/v1/courses/{course['id']}/join-code", headers=auth(teacher))

        assert response.status_code == 200
        assert response.json()["join_code"] == "FRESH555"
