import { expect, test } from "@playwright/test";
import {
  askTutor,
  createCourse,
  enroll,
  gotoHydrated,
  IN_MATERIAL_QUESTION,
  minimalPdf,
  openAs,
  OUTSIDE_MATERIAL_QUESTION,
  PHOTOSYNTHESIS_LINES,
  registerAccount,
  unique,
  uploadDocument,
} from "./helpers";
import type { Course, Session } from "./helpers";

/** Flow 6: the teacher's dashboards show only their subjects, with real activity. */
test.describe("Paneles del docente", () => {
  let teacher: Session;
  let otherTeacher: Session;
  let student: Session;
  let course: Course;
  let otherCourse: Course;

  test.beforeAll(async () => {
    teacher = await registerAccount("teacher", "Docente Paneles");
    otherTeacher = await registerAccount("teacher", "Docente Ajeno");
    student = await registerAccount("student", `Valentina ${unique("p")}`);
    course = await createCourse(teacher, `Biología ${unique("t")}`);
    otherCourse = await createCourse(otherTeacher, `Historia ${unique("h")}`);
    await uploadDocument(teacher, course.id, "fotosintesis.pdf", minimalPdf(PHOTOSYNTHESIS_LINES));
    await enroll(teacher, course, student);
    // One question the material answers and one it does not ("Sin material").
    await askTutor(student, course.id, IN_MATERIAL_QUESTION);
    await askTutor(student, course.id, OUTSIDE_MATERIAL_QUESTION);
  });

  test("temas: el tema del documento y «Sin material» con su recomendación", async ({ browser }) => {
    const { context, page } = await openAs(browser, teacher);
    await gotoHydrated(page, "/temas");
    await expect(page.getByRole("heading", { name: "Temas consultados" })).toBeVisible();
    await expect(page.getByText(course.name).first()).toBeVisible();

    const gap = page.getByRole("region", { name: "Preguntas sin material" });
    await expect(gap).toBeVisible();
    await expect(gap.getByRole("link", { name: "Subir material" })).toHaveAttribute("href", `/materias/${course.id}`);
    // Every topic comes with a recommendation for the teacher.
    await expect(gap).toContainText(/Recomendación: .{20,}/);
    // The sample question says what material is missing; it is collapsed until asked for.
    await gap.getByRole("button", { name: /pregunta de ejemplo/ }).click();
    await expect(gap).toContainText("Waterloo");

    await expect(page.getByRole("heading", { name: "fotosintesis", level: 3 })).toBeVisible();
    await context.close();
  });

  test("riesgo: aparece el estudiante aprobado", async ({ browser }) => {
    const { context, page } = await openAs(browser, teacher);
    await gotoHydrated(page, "/riesgo");
    const list = page.getByRole("list", { name: "Estudiantes por riesgo" });
    await expect(list.getByRole("button").filter({ hasText: student.user.name })).toHaveCount(1);
    await context.close();
  });

  test("otro docente no ve la materia ajena en su selector ni por enlace", async ({ browser }) => {
    const { context, page } = await openAs(browser, otherTeacher);
    for (const path of ["/temas", "/riesgo", "/materias"]) {
      await gotoHydrated(page, path);
      await expect(page.getByText(otherCourse.name).first()).toBeVisible();
      await expect(page.getByText(course.name)).toHaveCount(0);
    }
    await gotoHydrated(page, `/materias/${course.id}`);
    await expect(page.getByRole("heading", { name: "No encontramos esta materia" })).toBeVisible();
    await context.close();
  });
});
