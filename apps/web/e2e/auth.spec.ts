import { expect, test, type Page } from "@playwright/test";
import { axeViolations, COPY, credentials, enterEmail, enterPassword, LOCALES, sessionFile, signIn, useLocale, type Account } from "./support";

for (const locale of LOCALES) {
  const copy = COPY[locale];
  const dir = locale === "ar" ? "rtl" : "ltr";
  // Each language signs in with its own synthetic account, to stay inside the login rate limit.
  const account: Account = `auth-${locale}`;

  test.describe(`session against local Work Pulse (${locale})`, () => {
    test.beforeEach(async ({ page }) => useLocale(page, locale));

    test("an unauthenticated visit lands on an accessible sign-in page", async ({ page }) => {
      await page.goto("/app/");
      await expect(page).toHaveURL(/\/app\/sign-in$/);
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("wrong credentials get one generic message", async ({ page }) => {
      await page.goto("/app/sign-in");
      await enterEmail(page, locale, credentials(account).login);
      await enterPassword(page, locale, "not-the-password");
      await expect(page.getByRole("alert")).toContainText(copy.failed);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("sign-in rotates the CSRF token; the old token is refused; sign-out ends the session", async ({ page }) => {
      const tokens: string[] = [];
      const loginHeaders: (string | null)[] = [];
      page.on("response", async (response) => {
        if (response.url().endsWith("/api/v1/auth/csrf")) tokens.push(((await response.json()) as { data: { csrf_token: string } }).data.csrf_token);
      });
      page.on("request", (request) => {
        if (request.url().endsWith("/api/v1/auth/login")) loginHeaders.push(request.headers()["x-csrf-token"] ?? null);
      });

      await signIn(page, locale, account);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Auth");
      expect(tokens.length).toBeGreaterThanOrEqual(2);
      const [t0, t1] = [tokens[0]!, tokens[tokens.length - 1]!];
      expect(loginHeaders).toEqual([t0]); // login carried the pre-sign-in token
      expect(t1).not.toBe(t0); // and it rotated at sign-in

      // A write with the pre-sign-in token is refused by Rails (same origin, browser headers).
      const stale = await page.evaluate(async (token) => {
        const response = await fetch("/api/v1/auth/logout", { method: "DELETE", headers: { "X-CSRF-Token": token, Accept: "application/json" } });
        return response.status;
      }, t0);
      expect(stale).toBe(403);

      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      expect(await axeViolations(page)).toEqual([]);

      const signOut = page.getByRole("button", { name: copy.signOut });
      await signOut.click();
      await expect(page).toHaveURL(/\/app\/sign-in\?reason=signed-out$/);
      await expect(page.getByRole("status").filter({ hasText: copy.signedOut })).toBeVisible();

      // The cookie session really ended on the server.
      const me = await page.evaluate(async () => (await fetch("/api/v1/me", { headers: { Accept: "application/json" } })).status);
      expect(me).toBe(401);
    });

    test("a deep link survives sign-in", async ({ page }) => {
      await page.goto("/app/payroll");
      await expect(page).toHaveURL(/\/app\/sign-in\?redirect=%2Fpayroll$/);
      const { login, password } = credentials(account);
      await enterEmail(page, locale, login);
      await enterPassword(page, locale, password);
      await expect(page).toHaveURL(/\/app\/payroll$/);
    });

    test("signing out in one tab signs out the other", async ({ context, page }) => {
      await signIn(page, locale, account);
      const other = await context.newPage();
      await other.goto("/app/");
      await expect(other.getByRole("heading", { level: 1 })).toContainText("Auth");

      await other.getByRole("button", { name: copy.signOut }).click();
      await expect(other).toHaveURL(/sign-in\?reason=signed-out$/);
      await expect(page).toHaveURL(/sign-in\?reason=signed-out-elsewhere$/);
      await expect(page.getByRole("status").filter({ hasText: copy.sessionEnded })).toBeVisible();
    });

    test("keyboard only: skip link, both steps, submit", async ({ page }) => {
      const { login, password } = credentials(account);
      await page.goto("/app/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: locale === "ar" ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content" })).toBeFocused();
      await page.getByRole("button", { name: copy.useEmail }).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("textbox", { name: copy.email }).focus();
      await page.keyboard.type(login);
      await page.keyboard.press("Enter");
      // Focus moves to the step heading; then "Change", "Forgot password?" (in the label row), then the password.
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeFocused();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: copy.forgot })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByLabel(copy.password, { exact: true })).toBeFocused();
      await page.keyboard.type(password);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/app\/$/);
    });
  });
}

test.describe("permission-driven navigation against local Work Pulse", () => {
  const navNames = async (page: Page) => {
    await page.goto("/app/");
    const nav = page.getByRole("navigation", { name: COPY.en.nav });
    await expect(nav.getByRole("link", { name: "Home" })).toBeVisible();
    return nav.getByRole("link").allTextContents();
  };

  test.beforeEach(async ({ page }) => useLocale(page, "en"));

  test.describe("owner", () => {
    test.use({ storageState: sessionFile("owner") });
    test("sees every section (an owner holds every permission)", async ({ page }) => {
      expect(await navNames(page)).toEqual(
        expect.arrayContaining(["Employees", "Branches", "Departments", "Job titles", "Holidays", "Payroll"]),
      );
    });
  });

  test.describe("staff without a role", () => {
    test.use({ storageState: sessionFile("staff") });
    test("sees only the caller-scoped sections", async ({ page }) => {
      expect(await navNames(page)).toEqual(["Home", "Attendance", "Shifts", "Requests", "Advances", "Adjustments", "Payroll"]);
    });
  });

  test.describe("a role with manage_branches", () => {
    test.use({ storageState: sessionFile("branches") });
    test("adds Branches only", async ({ page }) => {
      const names = await navNames(page);
      expect(names).toContain("Branches");
      expect(names).not.toContain("Employees");
      expect(names).not.toContain("Holidays");
    });
  });
});
