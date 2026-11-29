import { expect } from "@playwright/test";
import type { Browser, BrowserContext, Page } from "@playwright/test";

/**
 * Helpers for the E2E suite. It runs against a REAL backend with an empty database: every
 * account, subject and document is created by the tests themselves, like a real user would.
 */

/** Backend the frontend talks to (the same `NEXT_PUBLIC_API_URL` the build used). */
export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8000";
/** Must match the backend's `TEACHER_INVITE_CODE`. */
export const TEACHER_CODE = process.env.E2E_TEACHER_INVITE_CODE ?? "e2e-docente-codigo-secreto-2026";
export const PASSWORD = "clave-e2e-12345";

export type Role = "student" | "teacher";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Session {
  token: string;
  user: User;
  password: string;
}

export interface Course {
  id: string;
  name: string;
  join_code?: string | null;
  teacher_name: string;
}

let counter = 0;

/** A value unique to this run, so tests never collide with each other or with earlier runs. */
export function unique(tag: string): string {
  counter += 1;
  return `${tag}-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 6)}`;
}

/** A unique, deliverable-looking address (the backend rejects reserved TLDs such as `.test`). */
export const uniqueEmail = (tag: string) => `${unique(tag)}@e2e.tutomind.co`;

/** The interface notice; excludes Next.js's internal `role="alert"` route announcer. */
export const alerta = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

/** Sets the theme before the page loads (the layout script reads it from localStorage). */
export async function presetTheme(page: Page, theme: "dark" | "light") {
  await page.addInitScript((value) => window.localStorage.setItem("tm-theme", value), theme);
}

// ---------------------------------------------------------------------------------------------
// Backend API: fast setup for what a test does not exercise through the interface.
// ---------------------------------------------------------------------------------------------

async function call<T>(method: string, path: string, options: { token?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: BodyInit | undefined;
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form) {
    body = options.form;
  }
  const response = await fetch(`${API_URL}/api/v1${path}`, { method, headers, body });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} → ${response.status}: ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

interface LoginResponse {
  access_token: string;
  user: User;
}

export async function registerAccount(role: Role, name = role === "teacher" ? "Docente E2E" : "Estudiante E2E"): Promise<Session> {
  const email = uniqueEmail(role);
  const response = await call<LoginResponse>("POST", "/auth/register", {
    json: { name, email, password: PASSWORD, teacher_invite_code: role === "teacher" ? TEACHER_CODE : null },
  });
  expect(response.user.role).toBe(role);
  return { token: response.access_token, user: response.user, password: PASSWORD };
}

/** Status of a sign-in attempt, without throwing (to prove an account does or does not exist). */
export async function loginStatus(email: string, password: string): Promise<number> {
  const response = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return response.status;
}

export const createCourse = (teacher: Session, name: string) =>
  call<Course>("POST", "/courses", { token: teacher.token, json: { name } });

export const listCourses = (session: Session) =>
  call<{ courses: Course[] }>("GET", "/courses", { token: session.token }).then((r) => r.courses);

export const requestJoin = (student: Session, joinCode: string) =>
  call<Course>("POST", "/enrollments", { token: student.token, json: { join_code: joinCode } });

export const decideEnrollment = (teacher: Session, courseId: string, studentId: string, status: "approved" | "rejected") =>
  call<unknown>("PATCH", `/courses/${courseId}/enrollments/${studentId}`, { token: teacher.token, json: { status } });

/** Student asks to join and the teacher approves: the student can use the tutor in that subject. */
export async function enroll(teacher: Session, course: Course, student: Session) {
  await requestJoin(student, course.join_code ?? "");
  await decideEnrollment(teacher, course.id, student.user.id, "approved");
}

/** Uploads a document and waits until the backend indexed it. */
export async function uploadDocument(teacher: Session, courseId: string, filename: string, pdf: Buffer) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), filename);
  const uploaded = await call<{ document_id: string }>("POST", `/courses/${courseId}/documents`, { token: teacher.token, form });
  await expect
    .poll(
      async () => {
        const { documents } = await call<{ documents: { document_id: string; status: string }[] }>(
          "GET",
          `/courses/${courseId}/documents`,
          { token: teacher.token },
        );
        return documents.find((d) => d.document_id === uploaded.document_id)?.status;
      },
      { timeout: 40_000 },
    )
    .toBe("indexed");
}

export interface Classroom {
  teacher: Session;
  student: Session;
  course: Course;
}

/** A teacher with one subject (with material) and one approved student: enough for every screen. */
export async function seedClassroom(): Promise<Classroom> {
  const teacher = await registerAccount("teacher", "Docente Aula");
  const student = await registerAccount("student", "Estudiante Aula");
  const course = await createCourse(teacher, `Biología ${unique("aula")}`);
  await uploadDocument(teacher, course.id, "fotosintesis.pdf", minimalPdf(PHOTOSYNTHESIS_LINES));
  await enroll(teacher, course, student);
  return { teacher, student, course };
}

/** Screens of each role; `:course` is replaced by the classroom's subject id. */
export const SCREENS: { role: Role | null; path: string }[] = [
  { role: null, path: "/login" },
  { role: null, path: "/registro" },
  { role: "teacher", path: "/" },
  { role: "teacher", path: "/riesgo" },
  { role: "teacher", path: "/temas" },
  { role: "teacher", path: "/materias" },
  { role: "teacher", path: "/materias/:course" },
  { role: "teacher", path: "/solicitudes" },
  { role: "student", path: "/" },
  { role: "student", path: "/tutor" },
];

/** Asks the tutor through the API and returns the whole streamed text. */
export async function askTutor(student: Session, courseId: string, question: string): Promise<string> {
  const response = await fetch(`${API_URL}/api/v1/tutor/chat/stream`, {
    method: "POST",
    headers: { Authorization: `Bearer ${student.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ course_id: courseId, student_level: "basic", messages: [{ role: "user", content: question }] }),
  });
  expect(response.status).toBe(200);
  return response.text();
}

// ---------------------------------------------------------------------------------------------
// Browser sessions.
// ---------------------------------------------------------------------------------------------

/** Opens the app already signed in as `session`, the same way a successful login leaves it. */
export async function signIn(page: Page, session: Session) {
  await page.addInitScript(
    ({ token, user }) => {
      window.localStorage.setItem("tm-token", token);
      window.localStorage.setItem("tm-user", JSON.stringify(user));
    },
    { token: session.token, user: session.user },
  );
}

/** A separate browser (its own storage) for one person: teacher and student never share a session. */
export async function openAs(browser: Browser, session: Session): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, session);
  return { context, page };
}

/** Waits until the client hydrated: submitting before that would be a native form submit. */
export async function gotoHydrated(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/** Signs in through the real login form. */
export async function loginWithForm(page: Page, email: string, password: string) {
  await gotoHydrated(page, "/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

// ---------------------------------------------------------------------------------------------
// Documents.
// ---------------------------------------------------------------------------------------------

/** A minimal but valid PDF with extractable text (ASCII, one sentence per line). */
export function minimalPdf(lines: string[]): Buffer {
  const escaped = lines.map((line) => line.replace(/[\\()]/g, (c) => `\\${c}`));
  const stream = `BT /F1 12 Tf 72 720 Td 16 TL ${escaped.map((line) => `(${line}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

/** Course material about one rare topic, so "in the material" and "outside it" are unambiguous. */
export const PHOTOSYNTHESIS_LINES = [
  "La fotosintesis convierte la energia de la luz solar en energia quimica.",
  "Los cloroplastos contienen clorofila, el pigmento que captura la luz solar.",
  "Ejemplo. Una hoja expuesta al sol produce glucosa y libera oxigeno al aire.",
];
export const IN_MATERIAL_QUESTION = "¿Qué hacen los cloroplastos en la fotosintesis?";
export const OUTSIDE_MATERIAL_QUESTION = "¿Quién ganó la batalla de Waterloo y en qué año?";
/**
 * What the tutor says when the subject's documents do not cover the question: the backend answers
 * this itself, before any model runs, so it holds with or without `GEMINI_API_KEY`.
 */
export const NOT_FOUND_TEXT = /No encontré esto en los materiales de/;
