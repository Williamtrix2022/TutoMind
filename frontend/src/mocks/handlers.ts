import { delay, http, HttpResponse } from "msw";
import type { components } from "@/lib/api/schema";
import { MAX_SIZE_BYTES, MAX_SIZE_LABEL, matchType } from "@/lib/documents";
import {
  createCourse,
  decideEnrollment,
  listEnrollments,
  listStudentCourses,
  listTeacherCourses,
  requestEnrollment,
  studentAccess,
  updateCourse,
} from "./courses-store";
import { addDocument, listDocuments, removeDocument } from "./documents-store";
import { MOCK_HELP_REPLY, MOCK_STUDENTS, MOCK_TICKET_MESSAGES, MOCK_TICKETS, MOCK_TOPICS, MOCK_TUTOR_REPLY } from "./fixtures";

type LoginRequest = components["schemas"]["LoginRequest"];
type RegisterRequest = components["schemas"]["RegisterRequest"];
type Role = components["schemas"]["Role"];
type CourseListResponse = components["schemas"]["CourseListResponse"];
type EnrollmentListResponse = components["schemas"]["EnrollmentListResponse"];
type EnrollmentDecision = components["schemas"]["EnrollmentDecision"];
type NamedRequest = components["schemas"]["CourseCreateRequest"];
type JoinCourseRequest = components["schemas"]["JoinCourseRequest"];

type TicketUpdate = components["schemas"]["TicketUpdate"];
type TicketStatus = components["schemas"]["TicketStatus"];

const tickets = MOCK_TICKETS.map((t) => ({ ...t }));

const notFound = (message: string) => HttpResponse.json({ code: "not_found", message }, { status: 404 });
type LoginResponse = components["schemas"]["LoginResponse"];
type TutorChatRequest = components["schemas"]["TutorChatRequest"];
type TutorStreamEvent = components["schemas"]["TutorStreamEvent"];
type DocumentListResponse = components["schemas"]["DocumentListResponse"];
type CourseRiskResponse = components["schemas"]["CourseRiskResponse"];
type RiskLevel = components["schemas"]["RiskLevel"];

/** Mock accounts: an email containing "docente" signs in as a teacher. */
const roleForEmail = (email: string): Role => (/docente/i.test(email) ? "teacher" : "student");

/** The mock token carries the role, so each handler answers as the server would. */
const roleOf = (request: Request): Role =>
  request.headers.get("Authorization")?.endsWith("teacher") ? "teacher" : "student";

function session(role: Role, email: string, name?: string): LoginResponse {
  return {
    access_token: `mock-token-${role}`,
    token_type: "bearer",
    expires_in: 3600,
    user: {
      id: role === "teacher" ? "t1" : "s0",
      name: name ?? (role === "teacher" ? "Laura Gómez" : "Ana Ruiz"),
      email,
      role,
    },
  };
}

const FRUSTRATION_PATTERN = /no entiendo|no puedo|me rindo|frustr/i;

function sseStream(request: Request, body: TutorChatRequest): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const lastUserMessage = [...body.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const wantsHuman = body.request_human_help === true;
  const frustrated = !wantsHuman && FRUSTRATION_PATTERN.test(lastUserMessage);
  const frustratedMessages = body.messages.filter((m) => m.role === "user" && FRUSTRATION_PATTERN.test(m.content)).length;
  const persistent = frustrated && frustratedMessages >= 2;
  const reply = wantsHuman ? MOCK_HELP_REPLY : MOCK_TUTOR_REPLY;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: TutorStreamEvent) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));

      if (frustrated) {
        send({ type: "frustration", frustration: { detected: true, score: 0.8, adapted_tone: true } });
      }

      for (const chunk of reply.split(/(\s+)/)) {
        if (request.signal.aborted) {
          controller.close();
          return;
        }
        send({ type: "token", content: chunk });
        await delay(20);
      }

      if (!wantsHuman) {
        send({
          type: "sources",
          sources: [
            {
              document_id: "doc-1",
              title: "Guía de cálculo diferencial",
              page: 12,
              moodle_url: "https://moodle.example.edu/mod/resource/view.php?id=1",
            },
          ],
        });
      }

      if (wantsHuman || persistent) {
        send({
          type: "escalation",
          escalation: {
            suggested: true,
            reason: wantsHuman ? "student_requested" : "persistent_frustration",
            ticket_id: wantsHuman ? "T-1024" : null,
          },
        });
      }

      send({ type: "done", conversation_id: body.conversation_id ?? "conv-1" });
      controller.close();
    },
  });
}

export const handlers = [
  http.post("*/api/v1/auth/login", async ({ request }) => {
    const body = (await request.json()) as LoginRequest;
    // Contraseña de prueba para ver el estado de error del formulario.
    if (body.password === "incorrecta") {
      return HttpResponse.json(
        { code: "invalid_credentials", message: "Correo o contraseña incorrectos." },
        { status: 401 },
      );
    }
    const response = session(roleForEmail(body.email), body.email);
    await delay(300);
    return HttpResponse.json(response);
  }),

  http.post("*/api/v1/auth/register", async ({ request }) => {
    const body = (await request.json()) as RegisterRequest;
    if (body.email.toLowerCase().startsWith("ocupado")) {
      return HttpResponse.json({ code: "email_taken", message: "Ya existe una cuenta con ese correo." }, { status: 409 });
    }
    const code = body.teacher_invite_code?.trim();
    if (code && code !== "docente") {
      return HttpResponse.json(
        { code: "invalid_invite_code", message: "El código de docente no es válido." },
        { status: 422 },
      );
    }
    await delay(300);
    return HttpResponse.json(session(code ? "teacher" : "student", body.email, body.name), { status: 201 });
  }),

  http.get("*/api/v1/courses", async ({ request }) => {
    await delay(250);
    const response: CourseListResponse = {
      courses: roleOf(request) === "teacher" ? listTeacherCourses() : listStudentCourses(),
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/v1/courses", async ({ request }) => {
    const body = (await request.json()) as NamedRequest;
    await delay(300);
    return HttpResponse.json(createCourse(body.name.trim()), { status: 201 });
  }),

  http.patch("*/api/v1/courses/:courseId", async ({ params, request }) => {
    const body = (await request.json()) as NamedRequest;
    const course = updateCourse(String(params.courseId), { name: body.name.trim() });
    return course ? HttpResponse.json(course) : notFound("La materia no existe.");
  }),

  http.post("*/api/v1/courses/:courseId/join-code", async ({ params }) => {
    await delay(250);
    const course = updateCourse(String(params.courseId), { newCode: true });
    return course ? HttpResponse.json(course) : notFound("La materia no existe.");
  }),

  http.post("*/api/v1/enrollments", async ({ request }) => {
    const body = (await request.json()) as JoinCourseRequest;
    await delay(300);
    const result = requestEnrollment(body.join_code);
    if (result === "not_found") {
      return HttpResponse.json({ code: "invalid_join_code", message: "No existe una materia con ese código." }, { status: 404 });
    }
    if (result === "conflict") {
      return HttpResponse.json(
        { code: "already_requested", message: "Ya pediste unirte; espera la respuesta del docente." },
        { status: 409 },
      );
    }
    return HttpResponse.json(result, { status: 201 });
  }),

  http.get("*/api/v1/courses/:courseId/enrollments", async ({ params }) => {
    await delay(250);
    const courseId = String(params.courseId);
    const response: EnrollmentListResponse = { course_id: courseId, enrollments: listEnrollments(courseId) };
    return HttpResponse.json(response);
  }),

  http.patch("*/api/v1/courses/:courseId/enrollments/:studentId", async ({ params, request }) => {
    const body = (await request.json()) as EnrollmentDecision;
    await delay(250);
    const row = decideEnrollment(String(params.courseId), String(params.studentId), body.status);
    return row ? HttpResponse.json(row) : notFound("Ese estudiante no pidió unirse a esta materia.");
  }),

  http.delete("*/api/v1/courses/:courseId/documents/:documentId", async ({ params }) => {
    await delay(250);
    return removeDocument(String(params.courseId), String(params.documentId))
      ? new HttpResponse(null, { status: 204 })
      : notFound("El documento no existe en esta materia.");
  }),

  http.get("*/api/v1/courses/:courseId/documents", async ({ params }) => {
    await delay(250);
    const response: DocumentListResponse = {
      course_id: String(params.courseId),
      documents: listDocuments(String(params.courseId)),
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/v1/courses/:courseId/documents", async ({ params, request }) => {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return HttpResponse.json({ code: "invalid_request", message: "Falta el archivo." }, { status: 422 });
    }
    const type = matchType(file);
    if (!type) {
      return HttpResponse.json(
        { code: "unsupported_media_type", message: "Solo se admiten archivos PDF, DOCX y PPTX." },
        { status: 415 },
      );
    }
    if (file.size > MAX_SIZE_BYTES) {
      return HttpResponse.json(
        { code: "file_too_large", message: `El archivo supera el máximo de ${MAX_SIZE_LABEL}.` },
        { status: 413 },
      );
    }
    const title = form.get("title");
    await delay(900);
    const response = addDocument({
      courseId: String(params.courseId),
      file,
      mime: type.mime,
      title: typeof title === "string" && title ? title : null,
    });
    return HttpResponse.json(response, { status: 202 });
  }),

  http.post("*/api/v1/tutor/chat/stream", async ({ request }) => {
    const body = (await request.json()) as TutorChatRequest;
    const access = studentAccess(body.course_id);
    if (access === "pending") {
      return HttpResponse.json(
        { code: "enrollment_pending", message: "Tu solicitud a esta materia está pendiente de aprobación del docente." },
        { status: 403 },
      );
    }
    if (access !== "approved") {
      return HttpResponse.json({ code: "not_enrolled", message: "No estás inscrito en esta materia." }, { status: 403 });
    }
    return new HttpResponse(sseStream(request, body), {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
    });
  }),

  http.get("*/api/v1/analytics/courses/:courseId/risk", async ({ params, request }) => {
    const level = new URL(request.url).searchParams.get("level") as RiskLevel | null;
    const students = level ? MOCK_STUDENTS.filter((s) => s.risk_level === level) : MOCK_STUDENTS;
    const response: CourseRiskResponse = {
      course_id: String(params.courseId),
      summary: {
        green: MOCK_STUDENTS.filter((s) => s.risk_level === "green").length,
        yellow: MOCK_STUDENTS.filter((s) => s.risk_level === "yellow").length,
        red: MOCK_STUDENTS.filter((s) => s.risk_level === "red").length,
      },
      students,
    };
    await delay(400);
    return HttpResponse.json(response);
  }),

  http.get("*/api/v1/tickets", async ({ request }) => {
    const status = new URL(request.url).searchParams.get("status") as TicketStatus | null;
    await delay(250);
    return HttpResponse.json({ tickets: status ? tickets.filter((t) => t.status === status) : tickets });
  }),

  http.get("*/api/v1/tickets/:ticketId", async ({ params }) => {
    const ticket = tickets.find((t) => t.ticket_id === params.ticketId);
    await delay(250);
    return ticket ? HttpResponse.json({ ticket, messages: MOCK_TICKET_MESSAGES }) : notFound("La solicitud no existe.");
  }),

  http.patch("*/api/v1/tickets/:ticketId", async ({ params, request }) => {
    const body = (await request.json()) as TicketUpdate;
    const ticket = tickets.find((t) => t.ticket_id === params.ticketId);
    if (!ticket) return notFound("La solicitud no existe.");
    ticket.status = body.status;
    ticket.resolved_at = body.status === "resolved" ? new Date().toISOString() : null;
    await delay(250);
    return HttpResponse.json(ticket);
  }),

  http.get("*/api/v1/analytics/courses/:courseId/topics", async ({ params }) => {
    await delay(400);
    return HttpResponse.json({ ...MOCK_TOPICS, course_id: String(params.courseId) });
  }),
];
