import { expect, test } from "@playwright/test";
import {
  createCourse,
  enroll,
  gotoHydrated,
  IN_MATERIAL_QUESTION,
  minimalPdf,
  openAs,
  PHOTOSYNTHESIS_LINES,
  registerAccount,
  unique,
  uploadDocument,
} from "./helpers";

/**
 * Flow 5: a student approved in two subjects of two different teachers asks for help from
 * subject B. The request reaches teacher B only; teacher B reads the conversation and closes it.
 */
test("la solicitud de ayuda llega solo al docente de la materia", async ({ browser }) => {
  test.setTimeout(180_000);
  const teacherA = await registerAccount("teacher", "Docente Álvarez");
  const teacherB = await registerAccount("teacher", "Docente Benítez");
  const studentSession = await registerAccount("student", `Estudiante ${unique("s")}`);
  const courseA = await createCourse(teacherA, `Química ${unique("a")}`);
  const courseB = await createCourse(teacherB, `Biología ${unique("b")}`);
  await uploadDocument(teacherB, courseB.id, "fotosintesis.pdf", minimalPdf(PHOTOSYNTHESIS_LINES));
  await enroll(teacherA, courseA, studentSession);
  await enroll(teacherB, courseB, studentSession);

  // The student picks subject B in the tutor, asks, and asks for the teacher's help.
  const student = await openAs(browser, studentSession);
  await gotoHydrated(student.page, "/tutor");
  await student.page.getByLabel("Materia", { exact: true }).selectOption({ label: courseB.name });
  await expect(student.page.getByLabel("Materia", { exact: true })).toHaveValue(courseB.id);

  const box = student.page.getByPlaceholder(/Pregunta lo que no te quedó claro/);
  await box.fill(IN_MATERIAL_QUESTION);
  const [answer] = await Promise.all([
    student.page.waitForResponse((r) => r.url().includes("/tutor/chat/stream")),
    student.page.keyboard.press("Enter"),
  ]);
  await answer.finished();
  await expect(student.page.getByRole("log", { name: "Conversación con el tutor" })).toContainText("cloroplastos");

  await student.page.getByRole("button", { name: "Pedir ayuda al docente" }).click();
  const confirmation = student.page.getByRole("status").filter({ hasText: "Listo, tu docente ya tiene tu consulta" });
  await expect(confirmation).toBeVisible({ timeout: 30_000 });
  await expect(confirmation).toContainText(teacherB.user.name);

  // Teacher A (the student's other subject) does not receive it.
  const a = await openAs(browser, teacherA);
  await gotoHydrated(a.page, "/solicitudes");
  await expect(a.page.getByText("No tienes solicitudes abiertas.")).toBeVisible();
  await expect(a.page.getByText(studentSession.user.name)).toHaveCount(0);

  // Teacher B does, labelled with subject B.
  const b = await openAs(browser, teacherB);
  await gotoHydrated(b.page, "/solicitudes");
  const inbox = b.page.getByRole("list", { name: "Solicitudes de ayuda" });
  const request = inbox.getByRole("link").filter({ hasText: studentSession.user.name });
  await expect(request).toHaveCount(1);
  await expect(request).toContainText(courseB.name);

  // The detail shows the whole conversation, and the teacher marks it attended.
  await request.click();
  await expect(b.page).toHaveURL(/\/solicitudes\/[^/]+$/);
  await expect(b.page.getByRole("heading", { name: studentSession.user.name, level: 1 })).toBeVisible();
  const conversation = b.page.getByRole("log", { name: `Conversación de ${studentSession.user.name} con el tutor` });
  await expect(conversation).toContainText(IN_MATERIAL_QUESTION);
  await expect(conversation).toContainText("cloroplastos contienen clorofila");
  await b.page.getByRole("button", { name: "Marcar como atendida" }).click();
  await expect(b.page.getByRole("button", { name: "Reabrir" })).toBeVisible();

  // It leaves the open list and appears among the attended ones.
  await gotoHydrated(b.page, "/solicitudes");
  await expect(b.page.getByText("No tienes solicitudes abiertas.")).toBeVisible();
  await b.page.getByRole("radio", { name: "Atendidas" }).click();
  await expect(b.page.getByRole("list", { name: "Solicitudes de ayuda" }).getByRole("link").filter({ hasText: studentSession.user.name })).toContainText("Atendida");

  for (const actor of [student, a, b]) await actor.context.close();
});

test("si la frustración persiste el tutor ofrece al docente, y solo se registra al aceptar", async ({ browser }) => {
  test.setTimeout(120_000);
  const teacherSession = await registerAccount("teacher");
  const studentSession = await registerAccount("student");
  const course = await createCourse(teacherSession, `Biología ${unique("f")}`);
  await uploadDocument(teacherSession, course.id, "fotosintesis.pdf", minimalPdf(PHOTOSYNTHESIS_LINES));
  await enroll(teacherSession, course, studentSession);

  const { context, page } = await openAs(browser, studentSession);
  await gotoHydrated(page, "/tutor");
  const box = page.getByPlaceholder(/Pregunta lo que no te quedó claro/);
  const offer = page.getByText("¿Quieres que le envíe esta consulta y nuestro historial al profesor");

  async function sendAndWait(text: string) {
    await box.fill(text);
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/tutor/chat/stream")),
      page.keyboard.press("Enter"),
    ]);
    await response.finished();
  }

  // One frustrated message only softens the tone: the teacher is not offered yet.
  await sendAndWait("no entiendo nada, me rindo");
  await expect(offer).toHaveCount(0);

  await sendAndWait("sigo sin entender, esto es imposible, me rindo");
  await expect(offer).toBeVisible({ timeout: 30_000 });

  // Nothing reaches the teacher until the student accepts.
  const teacher = await openAs(browser, teacherSession);
  await gotoHydrated(teacher.page, "/solicitudes");
  await expect(teacher.page.getByText("No tienes solicitudes abiertas.")).toBeVisible();

  await page.getByRole("button", { name: "Sí, enviarla al profesor" }).click();
  await expect(page.getByText("Listo, tu docente ya tiene tu consulta")).toBeVisible({ timeout: 30_000 });
  await teacher.page.reload();
  await expect(teacher.page.getByRole("list", { name: "Solicitudes de ayuda" })).toContainText(studentSession.user.name);

  await context.close();
  await teacher.context.close();
});
