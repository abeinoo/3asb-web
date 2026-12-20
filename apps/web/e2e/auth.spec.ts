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
      await page.goto("/");
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("wrong credentials get one generic message", async ({ page }) => {
      await page.goto("/sign-in");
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
      await expect(page).toHaveURL(/\/sign-in\?reason=signed-out$/);
      await expect(page.getByRole("status").filter({ hasText: copy.signedOut })).toBeVisible();

      // The cookie session really ended on the server.
      const me = await page.evaluate(async () => (await fetch("/api/v1/me", { headers: { Accept: "application/json" } })).status);
      expect(me).toBe(401);
    });

    test("a deep link survives sign-in", async ({ page }) => {
      await page.goto("/payroll");
      await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fpayroll$/);
      const { login, password } = credentials(account);
      await enterEmail(page, locale, login);
      await enterPassword(page, locale, password);
      await expect(page).toHaveURL(/\/payroll$/);
    });

    test("both entry screens: one primary Continue, 'or', then two full-width secondary buttons", async ({ page }) => {
      const main = page.getByRole("main");
      const check = async (other: string) => {
        const continueButton = main.getByRole("button", { name: copy.continue, exact: true });
        const second = main.getByRole("button", { name: other, exact: true });
        await expect(continueButton).toHaveAttribute("data-variant", "primary");
        await expect(second).toHaveAttribute("data-variant", "quiet");
        const google = main.getByRole("button", { name: copy.google, exact: true });
        const boxes = [continueButton, main.getByText(copy.or, { exact: true }), second];
        if ((await google.count()) > 0) {
          await expect(google).toHaveAttribute("data-variant", "quiet");
          boxes.push(google);
        }
        const rects = await Promise.all(boxes.map((box) => box.boundingBox()));
        for (let i = 1; i < rects.length; i++) expect(rects[i]!.y).toBeGreaterThan(rects[i - 1]!.y); // stacked, in order
        // The secondary buttons match the primary's width and each other's height.
        for (const rect of [rects[2]!, ...(rects[3] ? [rects[3]] : [])]) {
          expect(Math.abs(rect.width - rects[0]!.width)).toBeLessThan(1);
          expect(Math.abs(rect.height - rects[2]!.height)).toBeLessThan(1);
        }
      };
      await page.goto("/sign-in");
      await expect(page.getByRole("textbox", { name: copy.phone })).toBeVisible();
      await check(copy.emailSubmit);

      await main.getByRole("button", { name: copy.emailSubmit, exact: true }).click();
      await expect(page).toHaveURL(/step=email/);
      await expect(page.getByRole("textbox", { name: copy.email })).toBeVisible();
      await check(copy.withPhone);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      expect(await axeViolations(page)).toEqual([]);

      await main.getByRole("button", { name: copy.withPhone, exact: true }).click();
      await expect(page.getByRole("textbox", { name: copy.phone })).toBeVisible();
      expect(new URL(page.url()).searchParams.get("step")).toBeNull();
    });

    test("email sign-in: the code request carries the CSRF token, and the answer is followed honestly", async ({ page }) => {
      // Whatever this Work Pulse has: 404 while email sign-in is off (or the route is absent),
      // 202 with a challenge when it is on. Either way the screen says only what the answer means.
      const sent: (string | null)[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("/api/v1/auth/email_otp")) sent.push(request.headers()["x-csrf-token"] ?? null);
      });
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      const address = `nobody-${locale}@example.test`; // synthetic; no account uses it
      await page.getByRole("button", { name: copy.emailSubmit }).click(); // from the mobile-number screen
      await expect(page).toHaveURL(/step=email/);
      await page.getByRole("textbox", { name: copy.email }).fill(address);
      const answer = page.waitForResponse((response) => response.url().endsWith("/api/v1/auth/email_otp"));
      await page.getByRole("button", { name: copy.continue, exact: true }).click();
      const status = (await answer).status();
      expect(sent).toHaveLength(1);
      expect(sent[0]).toBeTruthy(); // never refused for CSRF
      expect(status).not.toBe(403);
      if (status === 404) {
        // Off on this server: the password fallback, with the address kept.
        await expect(page).toHaveURL(/step=password/);
        await expect(page.getByRole("textbox", { name: copy.email })).toHaveValue(address);
        await expect(page.getByRole("button", { name: copy.backToEmail })).toHaveCount(0);
      } else {
        expect(status).toBe(202);
        await expect(page).toHaveURL(/step=code/);
      }
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("signing out in one tab signs out the other", async ({ context, page }) => {
      await signIn(page, locale, account);
      const other = await context.newPage();
      await other.goto("/");
      await expect(other.getByRole("heading", { level: 1 })).toContainText("Auth");

      await other.getByRole("button", { name: copy.signOut }).click();
      await expect(other).toHaveURL(/sign-in\?reason=signed-out$/);
      await expect(page).toHaveURL(/sign-in\?reason=signed-out-elsewhere$/);
      await expect(page.getByRole("status").filter({ hasText: copy.sessionEnded })).toBeVisible();
    });

    test("keyboard only: skip link, both steps, submit", async ({ page }) => {
      const { login, password } = credentials(account);
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: locale === "ar" ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content" })).toBeFocused();
      await page.getByRole("button", { name: copy.emailSubmit }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeFocused();
      await expect(page.getByRole("button", { name: copy.usePassword })).toHaveCount(0); // no password link on the email step
      await page.goto("/sign-in?step=password"); // the fallback still opens by its address
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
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
      await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
    });
  });
}

test.describe("permission-driven navigation against local Work Pulse", () => {
  const navNames = async (page: Page) => {
    await page.goto("/");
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
