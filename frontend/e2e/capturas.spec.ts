import { test } from "@playwright/test";
import { gotoHydrated, SCREENS, seedClassroom, signIn, presetTheme } from "./helpers";
import type { Classroom } from "./helpers";

/**
 * Checks nothing: walks every screen and saves screenshots in `e2e/screenshots/` to review the
 * design by eye (light, dark, desktop and mobile). Run with: npm run e2e:capturas
 */
let classroom: Classroom;

test.beforeAll(async () => {
  classroom = await seedClassroom();
});

for (const theme of ["dark", "light"] as const) {
  test(`capturas (${theme})`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    for (const { role, path } of SCREENS) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await presetTheme(page, theme);
      if (role) await signIn(page, classroom[role]);
      await gotoHydrated(page, path.replace(":course", classroom.course.id));
      // Lets the entrance animations finish (rings, bars, counters).
      await page.waitForTimeout(1800);
      const name = `${role ?? "publico"}${path.replace(/[/:]+/g, "-").replace(/-$/, "") || "-inicio"}`;
      await page.screenshot({ path: `e2e/screenshots/${info.project.name}-${theme}-${name}.png`, fullPage: true });
      await context.close();
    }
  });
}
