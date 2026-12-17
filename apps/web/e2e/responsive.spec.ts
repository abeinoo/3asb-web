/**
 * Responsive and visual evidence (architecture §8: 320 / 768 / 1280), in both
 * directions, with axe on every page and no horizontal overflow.
 */
import { expect, test, type Page } from "@playwright/test";
import { axeViolations, COPY, LOCALES, SCREENSHOT_DIR, sessionFile, useLocale } from "./support";

const WIDTHS = [320, 768, 1280] as const;

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal overflow").toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
}

for (const locale of LOCALES) {
  const copy = COPY[locale];

  for (const width of WIDTHS) {
    test.describe(`${locale} at ${width}px`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 740 : 900 });
        await useLocale(page, locale);
      });

      test("sign-in", async ({ page }) => {
        await page.goto("/app/sign-in");
        await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: `${SCREENSHOT_DIR}/sign-in-${locale}-${width}.png`, fullPage: true });
      });

      test.describe("signed in as owner", () => {
        test.use({ storageState: sessionFile("owner") });

        test("home, menu and a section", async ({ page }) => {
          await page.goto("/app/");
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await settle(page);
          await page.screenshot({ path: `${SCREENSHOT_DIR}/home-${locale}-${width}.png`, fullPage: true });

          const menu = page.getByRole("button", { name: copy.menu, exact: true });
          if (width < 768) {
            await menu.click();
            const dialog = page.getByRole("dialog");
            await expect(dialog).toBeVisible();
            await page.waitForTimeout(400); // the 320 ms sheet animation
            expect(await axeViolations(page)).toEqual([]);
            await page.screenshot({ path: `${SCREENSHOT_DIR}/menu-${locale}-${width}.png` });
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
            await expect(menu).toBeFocused();
          } else {
            await expect(menu).toBeHidden();
            await expect(page.getByRole("navigation", { name: copy.nav })).toBeVisible();
          }

          await page.goto("/app/payroll");
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await settle(page);
          if (width === 1280) await page.screenshot({ path: `${SCREENSHOT_DIR}/section-${locale}-${width}.png`, fullPage: true });
        });
      });
    });
  }
}

test.describe("dark mode (system preference)", () => {
  test.use({ storageState: sessionFile("owner"), colorScheme: "dark" });

  for (const locale of LOCALES) {
    test(`${locale}: home stays axe-clean`, async ({ page }) => {
      await useLocale(page, locale);
      await page.goto("/app/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await settle(page);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/home-${locale}-1280-dark.png`, fullPage: true });
    });
  }
});
