import pytest
from pydantic import TypeAdapter
from sqlalchemy import func, select

from app.db.models import User
from app.schemas import LoginResponse

URL = "/api/v1/auth/register"
CODE = "codigo-secreto-de-docentes"


@pytest.fixture
def with_invite_code(settings):
    settings.teacher_invite_code = CODE
    return settings


def register(api, email="ana@uni.edu", name="Ana Torres", password="clave-segura", **extra):
    return api.post(URL, json={"name": name, "email": email, "password": password, **extra})


def users(session) -> int:
    return session.scalar(select(func.count()).select_from(User))


def test_without_a_code_the_account_is_a_student(api, session):
    response = register(api)

    assert response.status_code == 201
    body = response.json()
    TypeAdapter(LoginResponse).validate_python(body)
    assert body["user"]["role"] == "student"
    assert body["user"]["name"] == "Ana Torres"
    assert "password" not in response.text.lower()


def test_the_returned_session_works(api):
    token = register(api).json()["access_token"]

    assert (
        api.get("/api/v1/courses", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    )


def test_the_new_account_can_log_in(api):
    register(api, email="luis@uni.edu", password="otra-clave-1")

    login = api.post(
        "/api/v1/auth/login", json={"email": "luis@uni.edu", "password": "otra-clave-1"}
    )

    assert login.status_code == 200


def test_the_right_invite_code_makes_a_teacher(api, with_invite_code):
    response = register(api, email="profe@uni.edu", teacher_invite_code=CODE)

    assert response.status_code == 201
    assert response.json()["user"]["role"] == "teacher"


def test_a_wrong_invite_code_is_rejected_and_creates_nothing(api, session, with_invite_code):
    before = users(session)

    response = register(api, teacher_invite_code="adivinando")

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_invite_code"
    assert users(session) == before


def test_no_one_becomes_a_teacher_when_no_code_is_configured(api, session, settings):
    settings.teacher_invite_code = ""

    response = register(api, teacher_invite_code="")

    assert response.status_code == 201 and response.json()["user"]["role"] == "student"
    assert register(api, email="x@uni.edu", teacher_invite_code="cualquiera").status_code == 422


def test_the_code_is_compared_exactly(api, with_invite_code):
    assert register(api, teacher_invite_code=CODE.upper()).status_code == 422
    assert register(api, email="b@uni.edu", teacher_invite_code=CODE + " ").status_code == 422


def test_an_email_already_registered_is_409_whatever_the_case(api):
    register(api, email="ana@uni.edu")

    response = register(api, email="ANA@Uni.edu")

    assert response.status_code == 409
    assert response.json()["code"] == "email_taken"


@pytest.mark.parametrize(
    "overrides",
    [{"name": "   "}, {"name": ""}, {"password": "corta"}, {"email": "no-es-correo"}],
)
def test_invalid_data_is_422(api, session, overrides):
    before = users(session)

    response = register(api, **overrides)

    assert response.status_code == 422
    assert users(session) == before


def test_the_name_is_trimmed(api):
    assert register(api, name="  Ana  ").json()["user"]["name"] == "Ana"


def test_a_weak_invite_code_is_refused_in_production():
    from pydantic import ValidationError

    from app.core.config import Settings

    with pytest.raises(ValidationError, match="TEACHER_INVITE_CODE"):
        Settings(
            _env_file=None, environment="production", jwt_secret="x" * 40, teacher_invite_code="123"
        )
