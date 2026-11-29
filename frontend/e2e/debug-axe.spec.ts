import AxeBuilder from "@axe-core/playwright";
import { test } from "@playwright/test";
import { gotoHydrated, SCREENS, seedClassroom, signIn, presetTheme } from "./helpers";
import type { Classroom } from "./helpers";

// Diagnostic tool: prints colors and contrast ratios of each failing node. Not run by `npm run e2e`.
let classroom: Classroom;

test.beforeAll(async () => {
  classroom = await seedClassroom();
});

for (const theme of ["dark", "light"] as const) {
  for (const { role, path } of SCREENS) {
    test(`debug-axe ${role ?? "público"} ${path} ${theme}`, async ({ page }) => {
      await presetTheme(page, theme);
      if (role) await signIn(page, classroom[role]);
      await gotoHydrated(page, path.replace(":course", classroom.course.id));
      await page.waitForTimeout(2000);
      const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
      for (const v of violations) {
        for (const n of v.nodes) {
          const d = n.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number; expectedContrastRatio?: string } | undefined;
          const text = await page.locator(n.target.join(" ")).first().innerText().catch(() => "?");
          console.log(`[${theme}] ${path} | "${text.replace(/\s+/g, " ").slice(0, 40)}" fg=${d?.fgColor} bg=${d?.bgColor} ratio=${d?.contrastRatio} need=${d?.expectedContrastRatio}`);
        }
      }
    });
  }
}
