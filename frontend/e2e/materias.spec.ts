import { expect, test } from "@playwright/test";
import {
  alerta,
  gotoHydrated,
  IN_MATERIAL_QUESTION,
  listCourses,
  minimalPdf,
  NOT_FOUND_TEXT,
  openAs,
  OUTSIDE_MATERIAL_QUESTION,
  PHOTOSYNTHESIS_LINES,
  registerAccount,
  unique,
} from "./helpers";
import type { Page } from "@playwright/test";

/** Sends a question in the tutor and waits until its streamed answer finished. */
async function ask(page: Page, question: string) {
  const box = page.getByPlaceholder(/Pregunta lo que no te quedó claro/);
  await box.fill(question);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/tutor/chat/stream")),
    page.keyboard.press("Enter"),
  ]);
  await response.finished();
}

/**
 * Flows 2-4: the teacher creates a subject and uploads its material; a student joins with the
 * code, waits for approval, and then the tutor answers only from that material.
 */
test("materia completa: código, documento, aprobación y tutor solo con el material", async ({ browser }) => {
  test.setTimeout(180_000);
  const teacherSession = await registerAccount("teacher", "Profesora Rivas");
  const studentSession = await registerAccount("student", "Tomás Alumno");
  const teacher = await openAs(browser, teacherSession);
  const student = await openAs(browser, studentSession);
  const courseName = `Biología ${unique("e2e")}`;

  // 2. The teacher creates the subject and lands on its page, with its join code.
  await gotoHydrated(teacher.page, "/materias");
  await teacher.page.getByLabel("Nueva materia").fill(courseName);
  await teacher.page.getByRole("button", { name: "Crear materia" }).click();
  await expect(teacher.page).toHaveURL(/\/materias\/[^/]+$/, { timeout: 20_000 });
  await expect(teacher.page.getByRole("heading", { name: courseName, level: 1 })).toBeVisible();
  await expect(teacher.page.getByRole("heading", { name: "Código para unirse" })).toBeVisible();
  const created = (await listCourses(teacherSession)).find((c) => c.name === courseName);
  const joinCode = created?.join_code ?? "";
  expect(joinCode).toMatch(/^[A-Z0-9]{6,}$/);
  // The code the teacher shares is the one on screen (shown in groups of four).
  await expect(teacher.page.getByText(joinCode.slice(0, 4), { exact: true }).first()).toBeVisible();

  // Uploads a PDF to the subject; it reaches "Indexado".
  const filename = `fotosintesis-${unique("doc")}.pdf`;
  await teacher.page.locator('input[type="file"]').setInputFiles({ name: filename, mimeType: "application/pdf", buffer: minimalPdf(PHOTOSYNTHESIS_LINES) });
  await expect(teacher.page.getByRole("listitem").filter({ hasText: filename }).last()).toContainText("Indexado", { timeout: 40_000 });

  // A file that is not PDF, DOCX or PPTX is refused before uploading.
  await teacher.page.locator('input[type="file"]').setInputFiles({ name: "virus.exe", mimeType: "application/octet-stream", buffer: Buffer.from("x") });
  await expect(alerta(teacher.page).first()).toBeVisible();

  // 3. Before joining, the tutor asks for a subject code.
  await gotoHydrated(student.page, "/tutor");
  await expect(student.page.getByRole("heading", { name: "Únete a una materia para usar el tutor" })).toBeVisible();

  // The student joins from their home with the code: the request is pending.
  await gotoHydrated(student.page, "/");
  await student.page.getByLabel("Unirme a una materia").fill(joinCode);
  await student.page.getByRole("button", { name: "Unirme" }).click();
  await expect(student.page.getByRole("status").filter({ hasText: `Pediste unirte a ${courseName}` })).toBeVisible();
  const myCourses = student.page.getByRole("list", { name: "Materias a las que te uniste" });
  await expect(myCourses.getByRole("listitem").filter({ hasText: courseName })).toContainText("Pendiente");

  // The tutor stays locked while the request is pending.
  await gotoHydrated(student.page, "/tutor");
  await expect(student.page.getByRole("heading", { name: "Tu docente aún no aprueba tu solicitud" })).toBeVisible();
  await expect(student.page.getByPlaceholder(/Pregunta lo que no te quedó claro/)).toHaveCount(0);

  // The teacher sees the request on the subject page and approves it.
  await teacher.page.reload();
  const row = teacher.page.getByRole("listitem").filter({ hasText: studentSession.user.email });
  await expect(row).toContainText("Pidió unirse");
  await row.getByRole("button", { name: "Aprobar" }).click();
  await expect(teacher.page.getByRole("heading", { name: /^Estudiantes/ })).toContainText("1");
  await expect(teacher.page.getByText("No hay solicitudes por revisar.")).toBeVisible();

  // 4. Now the tutor opens in that subject and answers from its material.
  await gotoHydrated(student.page, "/tutor");
  await expect(student.page.getByRole("heading", { name: "¿Qué quieres repasar?" })).toBeVisible({ timeout: 20_000 });
  await expect(student.page.getByText(courseName).first()).toBeVisible();

  const log = student.page.getByRole("log", { name: "Conversación con el tutor" });
  await ask(student.page, IN_MATERIAL_QUESTION);
  await expect(log).toContainText("cloroplastos contienen clorofila", { timeout: 30_000 });
  await expect(log).toContainText("Fuente: fotosintesis");

  // A question outside the material: the tutor says so instead of answering from general knowledge.
  await ask(student.page, OUTSIDE_MATERIAL_QUESTION);
  await expect(log.getByText(NOT_FOUND_TEXT)).toBeVisible({ timeout: 30_000 });
  await expect(log).not.toContainText("1815");
  await expect(log).not.toContainText("Napoleón");

  await teacher.context.close();
  await student.context.close();
});

test("un código que no existe muestra el error y no crea solicitudes", async ({ browser }) => {
  const studentSession = await registerAccount("student");
  const { context, page } = await openAs(browser, studentSession);
  await gotoHydrated(page, "/");
  await page.getByLabel("Unirme a una materia").fill("ZZZZ9999");
  await page.getByRole("button", { name: "Unirme" }).click();
  await expect(page.getByText("No encontramos una materia con ese código")).toBeVisible();
  await expect(page.getByRole("list", { name: "Materias a las que te uniste" })).toHaveCount(0);
  await context.close();
});

test("las secciones de docente están bloqueadas para un estudiante", async ({ browser }) => {
  const { context, page } = await openAs(browser, await registerAccount("student"));
  await page.goto("/riesgo");
  await expect(page.getByRole("heading", { name: "Solo para docentes" })).toBeVisible();
  await context.close();
});
