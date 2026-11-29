import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { alerta, gotoHydrated, loginStatus, loginWithForm, PASSWORD, registerAccount, TEACHER_CODE, uniqueEmail } from "./helpers";
import type { Session } from "./helpers";

/** Flow 1: accounts are created from /registro; the teacher code is the only way to be a teacher. */
test.describe("Registro", () => {
  async function fillForm(page: import("@playwright/test").Page, name: string, email: string) {
    await gotoHydrated(page, "/registro");
    await page.getByLabel("Nombre").fill(name);
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  }

  test("un estudiante crea su cuenta y entra a su inicio", async ({ page }) => {
    const email = uniqueEmail("registro-estudiante");
    await fillForm(page, "Laura Estudiante", email);
    // The teacher code stays collapsed: a student never sees it unless they open it.
    await expect(page.getByLabel("Código de docente")).toHaveCount(0);
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Tus materias" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tutor" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Materias" })).toHaveCount(0);
  });

  test("con el código de docente la cuenta es de docente", async ({ page }) => {
    const email = uniqueEmail("registro-docente");
    await fillForm(page, "Mario Docente", email);
    await page.getByRole("button", { name: "¿Eres docente?" }).click();
    await page.getByLabel("Código de docente").fill(TEACHER_CODE);
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.getByRole("link", { name: "Materias" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Solicitudes" }).first()).toBeVisible();
  });

  test("un código de docente incorrecto muestra el error y no crea la cuenta", async ({ page }) => {
    const email = uniqueEmail("registro-codigo-malo");
    await fillForm(page, "Impostor", email);
    await page.getByRole("button", { name: "¿Eres docente?" }).click();
    await page.getByLabel("Código de docente").fill("codigo-incorrecto-123456");
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByText("El código de docente no es válido")).toBeVisible();
    await expect(page).toHaveURL(/\/registro/);
    expect(await loginStatus(email, PASSWORD)).toBe(401);
  });

  test("un correo ya registrado se señala junto al campo", async ({ page }) => {
    const existing = await registerAccount("student");
    await fillForm(page, "Otra persona", existing.user.email);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Ya existe una cuenta con ese correo")).toBeVisible();
  });
});

test.describe("Login", () => {
  test("entra con la cuenta creada, sin elegir rol", async ({ page }) => {
    const student = await registerAccount("student");
    await loginWithForm(page, student.user.email, PASSWORD);
    await expect(page.getByRole("heading", { name: "Tus materias" })).toBeVisible();
  });

  test("contraseña incorrecta muestra un aviso y no entra", async ({ page }) => {
    const student = await registerAccount("student");
    await gotoHydrated(page, "/login");
    await page.getByLabel("Correo").fill(student.user.email);
    await page.getByLabel("Contraseña", { exact: true }).fill("contraseña-incorrecta");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(alerta(page)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("con el backend caído se explica en español, sin «Failed to fetch»", async ({ page }) => {
    await page.route("**/api/v1/auth/login", (route) => route.abort("connectionrefused"));
    await gotoHydrated(page, "/login");
    await page.getByLabel("Correo").fill("alguien@e2e.tutomind.co");
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(alerta(page)).toContainText("No pudimos conectar con el servidor");
    await expect(page.getByText("Failed to fetch")).toHaveCount(0);
  });

  test("sin sesión, entrar a una sección privada lleva al login", async ({ page }) => {
    await page.goto("/riesgo");
    await expect(page).toHaveURL(/\/login/);
  });
});

/** After a sign-out, the next person to sign in on the same browser may have another role. */
test.describe("Cambio de cuenta en el mismo navegador", () => {
  async function signOutFromMaterias(page: Page, teacher: Session) {
    await loginWithForm(page, teacher.user.email, teacher.password);
    await gotoHydrated(page, "/materias");
    await page.getByRole("button", { name: "Cerrar sesión" }).first().click();
    await expect(page).toHaveURL(/\/login\?next=%2Fmaterias/);
  }

  async function submitLogin(page: Page, email: string, password: string) {
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
  }

  test("un estudiante que entra tras un docente va a su inicio, no a una sección de docente", async ({ page }) => {
    const [teacher, student] = await Promise.all([registerAccount("teacher"), registerAccount("student")]);
    await signOutFromMaterias(page, teacher);

    await submitLogin(page, student.user.email, student.password);

    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Tus materias" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Solo para docentes" })).toHaveCount(0);
  });

  test("un docente que vuelve a entrar regresa a la sección donde estaba", async ({ page }) => {
    const teacher = await registerAccount("teacher");
    await signOutFromMaterias(page, teacher);

    await submitLogin(page, teacher.user.email, teacher.password);

    await expect(page).toHaveURL(/\/materias$/, { timeout: 30_000 });
  });
});
