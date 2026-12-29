/**
 * Phone one-time-code sign-in against REAL Work Pulse (phone_otp_sign_in.md §8.11, §15.4): the cookie,
 * the realm header, Origin, the phone CSRF token and the sign-out can only be proven against Rails.
 *
 * Runs only when E2E_PHONE_OUTBOX is set (see README "Phone sign-in"): Work Pulse in its TEST environment
 * with the E2E profile, on a disposable database seeded by work-pulse/seed_phone_sign_in.rb. Codes are read
 * by this test runner from the fake adapter's outbox file; no app API reveals them, and the app never sees it.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page, type Request } from "@playwright/test";

const outbox = process.env["E2E_PHONE_OUTBOX"];
const numbers = JSON.parse(process.env["E2E_PHONE_NUMBERS"] ?? "{}") as { phone?: string; unknown?: string };
test.skip(!outbox || !numbers.phone || !numbers.unknown, "Set E2E_PHONE_OUTBOX and E2E_PHONE_NUMBERS (see e2e/README.md).");

const REALM_KEY = "3asb.authRealm";
const national = (e164: string) => `0${e164.replace(/^\+20/, "")}`;
/** The step's text with the number and the running clocks (expiry, resend wait) taken out. */
const stepText = async (page: Page, e164: string) =>
  (await page.locator("main").innerText()).replaceAll(e164, "N").replace(/\d+:\d\d/g, "m:ss");

/** The newest code the fake adapter wrote for a destination, or null. Test runner only. */
function latestCode(destination: string): string | null {
  const lines = readFileSync(outbox!, "utf8").split("\n").filter(Boolean);
  const entries = lines.map((line) => JSON.parse(line) as { destination: string; code: string });
  return entries.filter((entry) => entry.destination === destination).at(-1)?.code ?? null;
}

async function codeFor(destination: string, after: string | null): Promise<string> {
  let code: string | null = null;
  await expect.poll(() => (code = latestCode(destination)) !== null && code !== after, { timeout: 15_000 }).toBe(true);
  return code!;
}

function watch(page: Page) {
  const requests: Request[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) requests.push(request);
  });
  return requests;
}
const pathOf = (request: Request) => `${request.method()} ${new URL(request.url()).pathname}`;

async function requestCode(page: Page, e164: string) {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeVisible();
  await page.getByRole("textbox", { name: /^Mobile number/ }).fill(national(e164));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check your phone" })).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("an unknown number gets the same screen and a real code (FD-47)", async ({ page }) => {
  const unknownBefore = latestCode(numbers.unknown!);
  await requestCode(page, numbers.unknown!);
  const unknownText = await stepText(page, numbers.unknown!);
  const phoneBefore = latestCode(numbers.phone!);
  await requestCode(page, numbers.phone!);
  const knownText = await stepText(page, numbers.phone!);
  expect(unknownText).toBe(knownText);
  // Both numbers are sent a code: before the code is verified nothing depends on the account (§2.12).
  await codeFor(numbers.unknown!, unknownBefore);
  await codeFor(numbers.phone!, phoneBefore);
});

test("an unknown number, after its valid code: Get Started (/welcome), and no session (FD-50)", async ({ page, context }) => {
  const requests = watch(page);
  const before = latestCode(numbers.unknown!);
  await requestCode(page, numbers.unknown!);
  const code = await codeFor(numbers.unknown!, before);
  await page.getByRole("textbox", { name: /^6-digit code/ }).fill(code);

  // Work Pulse decides, after the code: 422 auth.no_account; the screen only follows it to Get Started.
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { level: 1, name: "Get started with 3asb" })).toBeVisible();
  const verify = requests.find((request) => pathOf(request) === "POST /api/v1/auth/phone_otp/session");
  const response = await verify!.response();
  expect(response?.status()).toBe(422);
  expect(JSON.stringify(await response!.json())).toContain("auth.no_account");
  expect(await page.getByRole("link", { name: "Join an existing business" }).getAttribute("href")).toBe("/join");
  expect(await page.getByRole("link", { name: "My business already added me" }).getAttribute("href")).toBe("/activate");
  await expect(page.getByRole("link", { name: "Create a new business" })).toHaveCount(0);

  // Confirming the number is not a sign-in: no cookie, no realm, no /me in the phone realm.
  expect((await context.cookies()).find((entry) => entry.name === "wp_phone_session")).toBeUndefined();
  expect(await page.evaluate((key) => window.localStorage.getItem(key), REALM_KEY)).toBeNull();
  for (const me of requests.filter((request) => pathOf(request) === "GET /api/v1/me")) {
    expect(await me.headerValue("x-workpulse-auth-realm")).toBeNull();
  }

  // Joining goes through the invite-link step; it grants nothing by itself.
  await page.getByRole("link", { name: "Join an existing business" }).click();
  await expect(page).toHaveURL(/\/join$/);
  expect((await context.cookies()).find((entry) => entry.name === "wp_phone_session")).toBeUndefined();
});

test("signs in by phone through the cookie realm, survives a reload, and signs out", async ({ page, context }) => {
  const requests = watch(page);
  const before = latestCode(numbers.phone!);
  await requestCode(page, numbers.phone!);
  const code = await codeFor(numbers.phone!, before);

  // A wrong code first: no realm.
  const wrong = code === "000000" ? "111111" : "000000";
  await page.getByRole("textbox", { name: /^6-digit code/ }).fill(wrong);
  await expect(page.getByText("That code isn't right. Check it and try again.")).toBeVisible();
  expect(await page.evaluate((key) => window.localStorage.getItem(key), REALM_KEY)).toBeNull();

  await page.getByRole("textbox", { name: /^6-digit code/ }).fill(code);
  await expect(page.getByText("Mobile sign-in").first()).toBeVisible();

  // The realm, the cookie and the requests.
  expect(await page.evaluate((key) => window.localStorage.getItem(key), REALM_KEY)).toBe("api_cookie");
  const cookie = (await context.cookies()).find((entry) => entry.name === "wp_phone_session");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  const signIn = requests.filter((request) => new URL(request.url()).pathname.startsWith("/api/v1/auth/phone_otp"));
  for (const request of signIn) {
    expect(await request.headerValue("x-csrf-token")).toBeNull();
    expect(await request.headerValue("x-workpulse-auth-realm")).toBeNull();
  }
  expect(requests.map(pathOf)).not.toContain("GET /api/v1/auth/csrf");
  const me = requests.filter((request) => pathOf(request) === "GET /api/v1/me").at(-1)!;
  expect(await me.headerValue("x-workpulse-auth-realm")).toBe("api_cookie");
  expect(page.url()).not.toContain(code);
  const stored = await page.evaluate(() => JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage }));
  expect(stored).not.toContain(code);

  // A reload keeps the session (cookie + header).
  await page.reload();
  await expect(page.getByText("Mobile sign-in").first()).toBeVisible();

  // Sign out: the phone session only, with the phone token; then the realm is left.
  requests.length = 0;
  await page.getByRole("button", { name: "Sign out", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeVisible();
  const signOut = requests.find((request) => pathOf(request) === "DELETE /api/v1/auth/phone_otp/session");
  expect(signOut).toBeDefined();
  expect(await signOut!.headerValue("x-csrf-token")).toBeTruthy();
  expect((await signOut!.response())?.status()).toBe(200);
  expect(requests.map(pathOf)).not.toContain("DELETE /api/v1/auth/logout");
  expect(await page.evaluate((key) => window.localStorage.getItem(key), REALM_KEY)).toBeNull();
});

test("keeps the realm when the phone session has ended (401 auth.api_session_ended)", async ({ page, context }) => {
  const before = latestCode(numbers.phone!);
  await requestCode(page, numbers.phone!);
  await page.getByRole("textbox", { name: /^6-digit code/ }).fill(await codeFor(numbers.phone!, before));
  await expect(page.getByText("Mobile sign-in").first()).toBeVisible();

  // The browser loses the session cookie (a restart drops it): the header alone reaches Rails.
  await context.clearCookies();
  const ended = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/me");
  await page.reload();
  const response = await ended;
  expect(response.status()).toBe(401);
  expect(JSON.stringify(await response.json())).toContain("auth.api_session_ended");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeVisible();
  expect(await page.evaluate((key) => window.localStorage.getItem(key), REALM_KEY)).toBe("api_cookie");
});
