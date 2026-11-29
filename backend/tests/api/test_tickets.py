"""A student's request for help reaches the teacher of THAT subject, and only that teacher."""

import pytest
from pydantic import TypeAdapter

from app.db.models import Course, Enrollment, SupportTicket
from app.schemas import Ticket, TicketDetail, TicketListResponse
from app.services.llm import get_llm_client
from tests.sse import SpyLLM, parse_sse

CHAT = "/api/v1/tutor/chat/stream"


@pytest.fixture
def world(session, make_user):
    """Ana takes Álgebra with Ruiz and Física with Díaz."""
    ruiz = make_user("ruiz", role="teacher")
    diaz = make_user("diaz", role="teacher")
    ana = make_user("ana")
    session.add_all(
        [
            Course(id="alg", name="Álgebra", teacher_id=ruiz.id, join_code="ALGE2222"),
            Course(id="fis", name="Física", teacher_id=diaz.id, join_code="FISI3333"),
        ]
    )
    session.flush()
    for course_id in ("alg", "fis"):
        session.add(Enrollment(course_id=course_id, user_id=ana.id, status="approved"))
    session.flush()
    return {"ruiz": ruiz, "diaz": diaz, "ana": ana}


@pytest.fixture(autouse=True)
def spy(api):
    llm = SpyLLM()
    api.app.dependency_overrides[get_llm_client] = lambda: llm
    return llm


def ask_for_help(api, headers, course, question="¿cómo se despeja x en 2x + 3 = 7?"):
    """Like the app: a real question first, then "Sí, enviarla al profesor"."""
    first = parse_sse(
        api.post(
            CHAT,
            json={
                "course_id": course,
                "student_level": "basic",
                "messages": [{"role": "user", "content": question}],
            },
            headers=headers,
        ).text
    )
    conversation_id = first[-1]["conversation_id"]
    events = parse_sse(
        api.post(
            CHAT,
            json={
                "course_id": course,
                "conversation_id": conversation_id,
                "student_level": "basic",
                "request_human_help": True,
                "messages": [
                    {"role": "user", "content": question},
                    {"role": "assistant", "content": "Veamos."},
                    {"role": "user", "content": "Necesito ayuda de mi docente con este tema."},
                ],
            },
            headers=headers,
        ).text
    )
    escalation = next(e for e in events if e["type"] == "escalation")["escalation"]
    reply = "".join(e["content"] for e in events if e["type"] == "token")
    return escalation["ticket_id"], reply


def tickets(api, headers, **params):
    return api.get("/api/v1/tickets", headers=headers, params=params)


class TestRouting:
    def test_the_ticket_goes_to_the_teacher_of_that_subject(self, api, session, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "fis")

        assert session.get(SupportTicket, ticket_id).teacher_id == "diaz"
        assert [t["ticket_id"] for t in tickets(api, auth(world["diaz"])).json()["tickets"]] == [
            ticket_id
        ]
        assert tickets(api, auth(world["ruiz"])).json()["tickets"] == []

    def test_each_subject_routes_to_its_own_teacher(self, api, world, auth):
        alg, _ = ask_for_help(api, auth(world["ana"]), "alg")
        fis, _ = ask_for_help(api, auth(world["ana"]), "fis")

        ruiz = {t["ticket_id"] for t in tickets(api, auth(world["ruiz"])).json()["tickets"]}
        diaz = {t["ticket_id"] for t in tickets(api, auth(world["diaz"])).json()["tickets"]}
        assert (ruiz, diaz) == ({alg}, {fis})

    def test_the_student_is_told_who_will_answer(self, api, world, auth):
        _, reply = ask_for_help(api, auth(world["ana"]), "fis")

        assert "Usuario diaz" in reply and "Física" in reply


class TestList:
    def test_the_list_says_who_asked_where_and_about_what(self, api, world, auth):
        ask_for_help(api, auth(world["ana"]), "alg", question="¿qué es un vector?")

        body = tickets(api, auth(world["ruiz"])).json()

        TypeAdapter(TicketListResponse).validate_python(body)
        ticket = body["tickets"][0]
        assert (ticket["course_name"], ticket["student_name"], ticket["status"]) == (
            "Álgebra", "Usuario ana", "open",
        )  # fmt: skip
        # The real question, not the "I need my teacher" line the app sends.
        assert ticket["last_question"] == "¿qué es un vector?"

    def test_it_can_be_filtered_by_status(self, api, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg")
        api.patch(
            f"/api/v1/tickets/{ticket_id}", json={"status": "resolved"}, headers=auth(world["ruiz"])
        )

        assert tickets(api, auth(world["ruiz"]), status="open").json()["tickets"] == []
        assert len(tickets(api, auth(world["ruiz"]), status="resolved").json()["tickets"]) == 1

    def test_students_have_no_inbox(self, api, world, auth):
        assert tickets(api, auth(world["ana"])).status_code == 403


class TestDetail:
    def test_the_teacher_reads_the_whole_conversation(self, api, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg", question="¿qué es un vector?")

        response = api.get(f"/api/v1/tickets/{ticket_id}", headers=auth(world["ruiz"]))

        assert response.status_code == 200
        body = response.json()
        TypeAdapter(TicketDetail).validate_python(body)
        contents = [m["content"] for m in body["messages"]]
        assert contents[0] == "¿qué es un vector?"
        assert [m["role"] for m in body["messages"]][:2] == ["user", "assistant"]

    def test_another_teacher_cannot_read_it(self, api, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg")

        assert (
            api.get(f"/api/v1/tickets/{ticket_id}", headers=auth(world["diaz"])).status_code == 403
        )

    def test_unknown_ticket_is_404(self, api, world, auth):
        assert api.get("/api/v1/tickets/nope", headers=auth(world["ruiz"])).status_code == 404


class TestResolve:
    def test_marking_it_as_attended(self, api, session, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg")

        response = api.patch(
            f"/api/v1/tickets/{ticket_id}", json={"status": "resolved"}, headers=auth(world["ruiz"])
        )

        assert response.status_code == 200
        TypeAdapter(Ticket).validate_python(response.json())
        assert response.json()["status"] == "resolved"
        assert response.json()["resolved_at"] is not None

    def test_reopening_clears_the_resolution_time(self, api, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg")
        url = f"/api/v1/tickets/{ticket_id}"
        api.patch(url, json={"status": "resolved"}, headers=auth(world["ruiz"]))

        reopened = api.patch(url, json={"status": "open"}, headers=auth(world["ruiz"])).json()

        assert (reopened["status"], reopened["resolved_at"]) == ("open", None)

    def test_reopening_when_a_newer_request_is_open_is_refused(self, api, session, world, auth):
        old, _ = ask_for_help(api, auth(world["ana"]), "alg")
        teacher = auth(world["ruiz"])
        api.patch(f"/api/v1/tickets/{old}", json={"status": "resolved"}, headers=teacher)
        conversation_id = session.get(SupportTicket, old).conversation_id
        newer = _help_again(api, auth(world["ana"]), "alg", conversation_id)
        assert newer != old  # the student asked again in the same conversation

        response = api.patch(f"/api/v1/tickets/{old}", json={"status": "open"}, headers=teacher)

        assert response.status_code == 422

    def test_another_teacher_cannot_resolve_it(self, api, world, auth):
        ticket_id, _ = ask_for_help(api, auth(world["ana"]), "alg")

        response = api.patch(
            f"/api/v1/tickets/{ticket_id}", json={"status": "resolved"}, headers=auth(world["diaz"])
        )

        assert response.status_code == 403


def _help_again(api, headers, course, conversation_id):
    """Ask for help again inside an existing conversation; returns the new ticket id."""
    events = parse_sse(
        api.post(
            CHAT,
            json={
                "course_id": course,
                "conversation_id": conversation_id,
                "student_level": "basic",
                "request_human_help": True,
                "messages": [{"role": "user", "content": "Sigo necesitando ayuda."}],
            },
            headers=headers,
        ).text
    )
    return next(e for e in events if e["type"] == "escalation")["escalation"]["ticket_id"]
