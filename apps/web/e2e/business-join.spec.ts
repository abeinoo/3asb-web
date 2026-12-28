/**
 * Business discovery and the self-service join request against REAL Work Pulse, end to end:
 * search → business → employee information → ID photos → submitted (no code: contact verification
 * is off until OTP delivery is operational), then the business reviews the request in Work Pulse's own
 * Employee Add Requests page (the one list for manager, self-service join and invite-link requests) and approves it (an employee account
 * with the applicant's data and photos appears) or rejects it (no account ever appears).
 *
 * Runs only when E2E_JOIN_SEED and E2E_JOIN_DB_PORT are set (README "Business join"): Work Pulse
 * in its TEST environment with the E2E profile, on a DISPOSABLE PostgreSQL server seeded by
 * work-pulse/seed_business_join.rb. Nothing is intercepted: every request reaches Rails. The
 * applicant's contact stays unverified on the request and on the approved account.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { axeViolations, SCREENSHOT_DIR, useLocale, type Locale } from "./support";

const dbPort = process.env["E2E_JOIN_DB_PORT"];
const seed = JSON.parse(process.env["E2E_JOIN_SEED"] ?? "{}") as {
  reviewer?: { login: string; password: string };
  accepting?: string;
  closed?: string;
};
const railsOrigin = process.env["E2E_WORK_PULSE_ORIGIN"] ?? "http://127.0.0.1:3002";
test.skip(!dbPort || !seed.reviewer || !seed.accepting, "Set E2E_JOIN_DB_PORT and E2E_JOIN_SEED (see e2e/README.md).");
if (dbPort === "5432") throw new Error("E2E_JOIN_DB_PORT must be the disposable server, never the shared 5432");

const catalog = (locale: Locale) =>
  (JSON.parse(readFileSync(new URL(`../../../packages/i18n/catalogs/${locale}/shell.json`, import.meta.url), "utf8")) as {
    messages: Record<string, string>;
  }).messages;

// A real 1×1 PNG: Work Pulse identifies the type from the bytes, not the name.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

/** One fixed read of the disposable database (port checked above). */
function sql(query: string): string {
  return execFileSync("psql", ["-h", "127.0.0.1", "-p", dbPort!, "-U", "postgres", "-d", "work_pulse_3asb_e2e", "-v", "ON_ERROR_STOP=1", "-Atc", query], {
    encoding: "utf8",
  }).trim();
}

async function settle(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "horizontal overflow").toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.screenshot({ path: `${SCREENSHOT_DIR}/business-join-${name}.png`, fullPage: true });
}

/**
 * Each run's applicants are new people: Work Pulse keeps one open request per contact (and a
 * rejected contact waits before reapplying), so a rerun on the same database needs other numbers.
 */
const RUN = String(Date.now()).slice(-4);
const RUN_LETTERS = [...RUN].map((digit) => "ABCDEFGHIJ"[Number(digit)]).join("");
function applicantFor(first: string, last: string, slot: number): Applicant {
  const tail = `${slot}${RUN}`.slice(-5).padStart(5, "0");
  return {
    fullName: `${first} ${last} ${RUN_LETTERS}`,
    nationalId: `295041201${tail}`,
    phone: `010123${tail}`,
    e164: `+2010123${tail}`,
    email: `${first.toLowerCase()}.${tail}@join-e2e.invalid`,
  };
}

/** The hire date the reviewer enters on Work Pulse's approval form. */
const REVIEWED_HIRE_DATE = "2026-12-01";

interface Applicant {
  fullName: string;
  nationalId: string;
  /** National form, as typed; Work Pulse is sent +20…. */
  phone: string;
  e164: string;
  email: string;
}

async function applyToJoin(page: Page, locale: Locale, applicant: Applicant) {
  const m = catalog(locale);
  await useLocale(page, locale);
  await page.goto("/join");
  await expect(page.getByRole("heading", { level: 1, name: m["joinRequest.searchTitle"] })).toBeVisible();

  await page.getByRole("searchbox", { name: m["joinRequest.searchLabel"] }).fill("E2E Join");
  const results = page.getByRole("list", { name: m["joinRequest.results"] });
  await expect(results.getByRole("button")).toHaveCount(2);
  // Every registered business is listed; the one not accepting requests says so.
  await expect(results.getByRole("button", { name: new RegExp(seed.closed!) })).toContainText(m["joinRequest.notAccepting"]!);
  await expect(results.getByRole("button", { name: new RegExp(seed.accepting!) })).not.toContainText(m["joinRequest.notAccepting"]!);
  await settle(page, `search-${locale}`);

  await results.getByRole("button", { name: new RegExp(seed.accepting!) }).click();
  await expect(page.getByRole("heading", { level: 1, name: m["joinRequest.selectedTitle"] })).toBeVisible();
  await page.getByRole("button", { name: m["joinRequest.continue"], exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: m["joinRequest.infoTitle"] })).toBeVisible();
  // Work Pulse's own rule, before anything is stored: one name is not enough.
  await page.getByLabel(m["joinRequest.field.fullName"]!).fill("Salma");
  await page.getByRole("textbox", { name: new RegExp(`^${m["auth.phone"]}`) }).fill(applicant.phone);
  await page.getByRole("textbox", { name: new RegExp(`^${m["joinRequest.field.email"]}`) }).fill(applicant.email);
  await page.getByLabel(m["joinRequest.field.nationalId"]!).fill(applicant.nationalId);
  await page.getByLabel(m["joinRequest.field.idExpiry"]!).fill("2031-01-01");
  // No date of birth (it is read from the national ID) and no start date (the reviewer sets the hire date at approval).
  await expect(page.getByLabel(/Date of birth|تاريخ الميلاد/)).toHaveCount(0);
  await expect(page.getByLabel(/Start date|تاريخ بدء العمل/)).toHaveCount(0);
  await page.getByLabel(m["joinRequest.field.emergencyPhone"]!).fill("01098765432");
  await page.getByLabel(new RegExp(`^${m["joinRequest.field.notes"]}`)).fill("Synthetic E2E applicant.");
  await page.getByRole("button", { name: m["joinRequest.continue"], exact: true }).click();
  await expect(page.getByText(m["joinRequest.fieldError.needs_two_parts"]!)).toBeVisible();
  await settle(page, `info-error-${locale}`);

  await page.getByLabel(m["joinRequest.field.fullName"]!).fill(applicant.fullName);
  await page.getByRole("button", { name: m["joinRequest.continue"], exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: m["joinRequest.documentsTitle"] })).toBeVisible();
  await page.getByLabel(m["joinRequest.idFront"]!).setInputFiles({ name: "front.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel(m["joinRequest.idBack"]!).setInputFiles({ name: "back.png", mimeType: "image/png", buffer: PNG });
  await settle(page, `documents-${locale}`);

  // No contact step and no code: the request goes with the photos.
  const submit = page.waitForRequest((request) => request.url().endsWith("/api/v1/business_join_requests/submit"));
  await page.getByRole("button", { name: m["joinRequest.sendRequest"], exact: true }).click();
  expect((await submit).headers()["content-type"]).toContain("multipart/form-data");

  await expect(page.getByRole("heading", { level: 1, name: m["joinRequest.submittedTitle"] })).toBeVisible();
  await expect(page.getByText(m["joinRequest.pendingBadge"]!)).toBeVisible();
  await settle(page, `submitted-${locale}`);
}

/** The business's reviewer, in Work Pulse's Employee Add Requests pages (a separate browser context). */
async function review(browser: Browser, applicant: Applicant, decision: "approve" | "reject") {
  const context = await browser.newContext({ baseURL: railsOrigin, locale: "en-US" });
  const page = await context.newPage();
  await page.goto("/users/sign_in?with=email");
  await page.locator("input[name=email]").fill(seed.reviewer!.login);
  await page.locator("input[type=submit]").click();
  await page.locator("input[type=password]").fill(seed.reviewer!.password);
  await page.locator("input[type=submit]").click();
  await page.waitForURL((url) => !url.pathname.startsWith("/users/sign_in"));

  // The one Employee Add Requests list: the request is there, labelled as a self-service join.
  await page.goto("/employee_data_requests?source=directory");
  const row = page.locator("tbody tr", { hasText: applicant.fullName });
  await expect(row.locator('[data-testid="request-source"]')).toHaveAttribute("data-source", "directory");
  await page.screenshot({ path: `${SCREENSHOT_DIR}/business-join-review-list.png`, fullPage: true });
  await row.getByRole("link", { name: applicant.fullName }).click();
  await expect(page).toHaveURL(/\/employee_data_requests\/join_requests\/\d+$/);
  // The applicant's own data and both ID photos, served only to the reviewer.
  await expect(page.getByText(applicant.nationalId)).toBeVisible();
  await expect(page.getByText("Synthetic E2E applicant.")).toBeVisible();
  for (const img of await page.locator("img.edr-photo__img").all()) {
    expect(await img.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(page.locator("img.edr-photo__img")).toHaveCount(2);

  if (decision === "approve") {
    // The applicant gave no hire date: the reviewer enters it with the approval.
    await page.getByLabel("Hire date").fill(REVIEWED_HIRE_DATE);
    page.once("dialog", (dialog) => void dialog.accept());
    await page.screenshot({ path: `${SCREENSHOT_DIR}/business-join-review-page.png`, fullPage: true });
    await page.getByRole("button", { name: "Approve and create account" }).click();
    await expect(page.getByText("Request approved.")).toBeVisible();
  } else {
    await page.locator("textarea[name=decision_note]").fill("Synthetic rejection for the E2E suite.");
    await page.getByRole("button", { name: "Reject" }).click();
    await expect(page.getByText("Request rejected.")).toBeVisible();
  }
  await context.close();
}

test.describe("joining a business found in the directory, against Work Pulse", () => {
  test("an applicant's request, once approved, becomes an employee with their data and ID photos", async ({ page, browser }) => {
    const applicant = applicantFor("Salma", "Approved", 1);
    await applyToJoin(page, "en", applicant);

    // Submitted: a request and its profile, unverified, bound to the chosen business; no account.
    expect(
      sql(
        `SELECT r.status || '|' || r.source || '|' || coalesce(r.verified_channel, 'none') || '|' || (r.contact_verified_at IS NULL) || '|' || b.name || '|' || p.email ` +
          `FROM registration_requests r JOIN registration_request_profiles p ON p.registration_request_id = r.id JOIN businesses b ON b.id = r.business_id ` +
          `WHERE p.national_id = '${applicant.nationalId}'`,
      ),
    ).toBe(`pending_review|directory|none|true|${seed.accepting}|${applicant.email}`);
    expect(sql(`SELECT count(*) FROM users WHERE identity_card_number = '${applicant.nationalId}'`)).toBe("0");

    await review(browser, applicant, "approve");
    // The applicant's data, on the employee record; neither contact is marked verified (the
    // account's activation proves it later).
    expect(
      sql(
        `SELECT first_name || '|' || phone_number || '|' || email || '|' || hire_date || '|' || (phone_number_verified_at IS NULL) || '|' || (email_verified_at IS NULL) ` +
          `FROM users WHERE identity_card_number = '${applicant.nationalId}'`,
      ),
    ).toBe(`Salma|${applicant.e164}|${applicant.email}|${REVIEWED_HIRE_DATE}|true|true`);
    expect(
      sql(`SELECT count(*) FROM active_storage_attachments a JOIN users u ON a.record_type = 'User' AND a.record_id = u.id WHERE u.identity_card_number = '${applicant.nationalId}'`),
    ).toBe("2");
  });

  test("a rejected request never becomes an account (Arabic, right to left)", async ({ page, browser }) => {
    const applicant = applicantFor("Mona", "Rejected", 2);
    await applyToJoin(page, "ar", applicant);
    expect(await page.evaluate(() => document.documentElement.dir)).toBe("rtl");

    await review(browser, applicant, "reject");
    expect(sql(`SELECT count(*) FROM users WHERE identity_card_number = '${applicant.nationalId}'`)).toBe("0");
    expect(sql(`SELECT r.status FROM registration_requests r JOIN registration_request_profiles p ON p.registration_request_id = r.id WHERE p.national_id = '${applicant.nationalId}'`)).toBe("rejected");
  });
});
