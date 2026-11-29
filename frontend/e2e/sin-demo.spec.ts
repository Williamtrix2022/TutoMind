import { expect, test } from "@playwright/test";
import { gotoHydrated, SCREENS, seedClassroom, signIn } from "./helpers";
import type { Classroom } from "./helpers";

/** Flow 7: each person sees only their role; nothing mentions a demo. */
let classroom: Classroom;

test.beforeAll(async () => {
  classroom = await seedClassroom();
});

for (const { role, path } of SCREENS) {
  test(`sin selector de rol ni «demo»: ${role ?? "público"} ${path}`, async ({ page }) => {
    if (role) await signIn(page, classroom[role]);
    await gotoHydrated(page, path.replace(":course", classroom.course.id));
    await page.waitForTimeout(500);

    await expect(page.getByRole("radio", { name: /^(Estudiante|Docente)$/ })).toHaveCount(0);
    await expect(page.getByText(/Rol de la demo/i)).toHaveCount(0);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/\bdemo\b/i);
  });
}
