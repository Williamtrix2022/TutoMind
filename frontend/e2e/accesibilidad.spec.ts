import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { gotoHydrated, SCREENS, seedClassroom, signIn, presetTheme } from "./helpers";
import type { Classroom } from "./helpers";

/**
 * Accessibility audit (WCAG 2.1 A and AA) with axe, on every screen and in both themes.
 * Fails on serious or critical violations; the rest are printed for review.
 */
let classroom: Classroom;

test.beforeAll(async () => {
  classroom = await seedClassroom();
});

for (const theme of ["dark", "light"] as const) {
  for (const { role, path } of SCREENS) {
    test(`axe ${role ?? "público"} ${path} (${theme})`, async ({ page }) => {
      await presetTheme(page, theme);
      if (role) await signIn(page, classroom[role]);
      await gotoHydrated(page, path.replace(":course", classroom.course.id));
      // Waits for the entrance animations: axe measures the contrast of the final color.
      await page.waitForTimeout(2000);

      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = violations.map((v) => `${v.impact} · ${v.id} · ${v.nodes.length} nodos · ${v.nodes[0]?.target.join(" ")}`);
      if (summary.length) console.log(`\n[${theme}] ${path}\n  ${summary.join("\n  ")}`);

      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => v.id)).toEqual([]);
    });
  }
}
