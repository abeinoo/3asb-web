/**
 * The redesigned sign-in and onboarding against the isolated local Work Pulse
 * (synthetic database only), plus the visual evidence: ar/en × 320/768/1280,
 * with axe and an overflow check on every screenshot. The auth screens use the
 * light-only Nuqta candidate palette (FD-30); a system dark preference is checked
 * to leave them light and axe-clean.
 */
import { expect, test, type Page } from "@playwright/test";
import { axeViolations, COPY, credentials, LOCALES, SCREENSHOT_DIR, sessionFile, useLocale, type Locale } from "./support";

const WIDTHS = [320, 768, 1280] as const;
const SCHEMES = ["light"] as const;

const MORE = {
  en: { welcome: "Get started with 3asb", getStarted: "Get started", activate: "Set up your account", join: "Join a business", sendCode: "Send code", unavailable: "This way of sending codes isn't available right now", invalidLink: "This invite isn't valid anymore", invite: "Invite link or code", forgot: "Forgot password?", forgotTitle: "Forgot your password?", proto: "Verify your phone", protoInvalid: "Invalid code", haveInvite: "I have an invite link" },
  ar: { welcome: "ابدأ مع عصب", getStarted: "ابدأ الآن", activate: "جهّز حسابك", join: "انضم إلى نشاط تجاري", sendCode: "أرسل الرمز", unavailable: "طريقة الإرسال هذه غير متاحة الآن", invalidLink: "هذه الدعوة لم تعد صالحة", invite: "رابط الدعوة أو الرمز", forgot: "نسيت كلمة المرور؟", forgotTitle: "نسيت كلمة المرور؟", proto: "تحقّق من رقم جوالك", protoInvalid: "رمز غير صحيح", haveInvite: "لدي رابط دعوة" },
} as const satisfies Record<Locale, Record<string, string>>;

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal overflow").toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
}

/** A number in Egyptian national form: Work Pulse matches it to the +20 form the screen sends (CG-009). */
const SYNTHETIC_PHONE_NATIONAL = "01012340013";

test.describe("sign-in by mobile number against Work Pulse", () => {
  test("an owner gives a synthetic account a number; that account signs in with it", async ({ browser, page }) => {
    const owner = await browser.newContext({ storageState: sessionFile("owner"), baseURL: test.info().project.use.baseURL });
    const ownerPage = await owner.newPage();
    await ownerPage.goto("/");
    const email = credentials("auth-en").login;
    const status = await ownerPage.evaluate(
      async ({ email, phone }) => {
        const json = { Accept: "application/json", "Content-Type": "application/json" };
        const csrf = (await (await fetch("/api/v1/auth/csrf", { headers: json })).json()) as { data: { csrf_token: string } };
        const list = (await (await fetch("/api/v1/employees?per_page=100&status=all", { headers: json })).json()) as {
          data: { id: number; email?: string | null }[];
        };
        const employee = list.data.find((entry) => entry.email === email);
        if (!employee) return -1;
        const response = await fetch(`/api/v1/employees/${employee.id}`, {
          method: "PATCH",
          headers: { ...json, "X-CSRF-Token": csrf.data.csrf_token },
          body: JSON.stringify({ employee: { phone_number: phone } }),
        });
        return response.status;
      },
      { email, phone: SYNTHETIC_PHONE_NATIONAL },
    );
    await owner.close();
    expect(status).toBe(200);

    await useLocale(page, "en");
    await page.goto("/sign-in");
    const logins: unknown[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/v1/auth/login")) logins.push((request.postDataJSON() as { login: string }).login);
    });
    await page.getByRole("textbox", { name: COPY.en.phone }).fill("010 1234 0013"); // the first screen
    await page.getByRole("button", { name: COPY.en.continue, exact: true }).click();
    await page.getByLabel(COPY.en.password, { exact: true }).fill(credentials("auth-en").password);
    await page.getByRole("button", { name: COPY.en.submit, exact: true }).click();
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Auth");
    expect(logins).toEqual(["+201012340013"]);
    await page.getByRole("button", { name: COPY.en.signOut }).click();
    await expect(page).toHaveURL(/sign-in\?reason=signed-out$/);
  });
});

for (const locale of LOCALES) {
  const copy = COPY[locale];
  const more = MORE[locale];

  test.describe(`onboarding against Work Pulse (${locale})`, () => {
    test.beforeEach(async ({ page }) => useLocale(page, locale));

    test("activation reaches Rails and explains that no message channel is live", async ({ page }) => {
      await page.goto("/activate");
      await expect(page.getByRole("heading", { level: 1, name: more.activate })).toBeVisible();
      await page.getByRole("textbox", { name: copy.phone }).fill("010 9999 0000");
      const response = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/activation"));
      await page.getByRole("button", { name: more.sendCode, exact: true }).click();
      // The local server has no live SMS/WhatsApp channel: 422 otp.channel_unavailable, the same for any number.
      expect((await response).status()).toBe(422);
      await expect(page.getByRole("alert")).toContainText(more.unavailable);
      expect(await axeViolations(page)).toEqual([]);
    });

    test("an unknown invite link is refused on the field", async ({ page }) => {
      await page.goto("/join");
      // /join opens the business search; the invite link is one step away.
      await page.getByRole("button", { name: more.haveInvite }).click();
      await page.getByRole("textbox", { name: more.invite }).fill("synthetic-unknown-token");
      await page.getByRole("button", { name: copy.continue, exact: true }).click();
      await expect(page.getByText(more.invalidLink)).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  });

  test.describe(`auth screens with a dark system preference (${locale})`, () => {
    test.use({ colorScheme: "dark" });
    test("stay in the light candidate palette and axe-clean", async ({ page }) => {
      await useLocale(page, locale);
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
      const background = await page.locator("main").evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(background).toBe("rgb(255, 255, 255)"); // Nuqta Paper
      await settle(page);
    });
  });

  for (const scheme of SCHEMES) {
    for (const width of WIDTHS) {
      test.describe(`auth screens, ${locale}, ${width}px, ${scheme}`, () => {
        test.use({ colorScheme: scheme });
        test.beforeEach(async ({ page }) => {
          await page.setViewportSize({ width, height: width < 768 ? 740 : 860 });
          await useLocale(page, locale);
        });

        test("sign-in steps and get started", async ({ page }) => {
          test.slow(); // up to eight full-page screenshots, each after an axe pass
          const shot = (name: string) => page.screenshot({ path: `${SCREENSHOT_DIR}/auth/${name}-${locale}-${width}-${scheme}.png`, fullPage: true });
          await page.goto("/sign-in");
          await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
          await settle(page);
          await expect(page.getByRole("textbox", { name: copy.phone })).toBeVisible();
          await shot("1-sign-in-mobile");

          await page.getByRole("button", { name: copy.emailSubmit }).click();
          await expect(page.getByRole("textbox", { name: copy.email })).toBeVisible();
          await settle(page);
          await shot("1b-sign-in-email");

          await page.goBack();
          await expect(page.getByRole("textbox", { name: copy.phone })).toBeVisible();

          await page.getByRole("textbox", { name: copy.phone }).fill("010 1234 5678");
          await page.getByRole("button", { name: copy.continue, exact: true }).click();
          await expect(page.getByLabel(copy.password, { exact: true })).toBeVisible();
          await settle(page);
          await shot("2-sign-in-password");

          await page.getByRole("button", { name: more.forgot }).click();
          await expect(page.getByRole("heading", { level: 1, name: more.forgotTitle })).toBeFocused();
          await settle(page);
          await shot("2b-forgot-password");

          await page.goto("/welcome");
          await expect(page.getByRole("heading", { level: 1, name: more.welcome })).toBeVisible();
          await settle(page);
          await shot("3-get-started");

          if (width !== 768) {
            await page.goto("/activate");
            await expect(page.getByRole("heading", { level: 1, name: more.activate })).toBeVisible();
            await settle(page);
            await shot("4-activate");
          }

          // The development-only OTP UI prototype (not connected; CG-011).
          await page.goto("/prototype/otp");
          await expect(page.getByRole("heading", { level: 1, name: more.proto })).toBeVisible();
          await page.getByRole("textbox").first().fill("1234");
          await settle(page);
          await shot("5-otp-prototype");
          if (width !== 768) {
            // React Aria keeps the native radio visually hidden: press its visible label.
            await page.locator("label").filter({ hasText: more.protoInvalid }).click();
            await expect(page.getByRole("radio", { name: more.protoInvalid })).toBeChecked();
            await settle(page);
            await shot("5b-otp-prototype-invalid");
          }
        });
      });
    }
  }
}
