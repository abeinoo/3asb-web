import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export type Locale = "ar" | "en";
export const LOCALES: readonly Locale[] = ["ar", "en"];
export type Account = "owner" | "staff" | "branches" | "auth-ar" | "auth-en";
/** Accounts whose session is saved once by auth.setup.ts and reused. */
export const SESSION_ACCOUNTS = ["owner", "staff", "branches"] as const;
export type SessionAccount = (typeof SESSION_ACCOUNTS)[number];

/** The saved cookie session of an account (gitignored; local synthetic accounts only). */
export function sessionFile(account: SessionAccount): string {
  return `e2e/.auth/${account}.json`;
}

interface Credential {
  login: string;
  password: string;
}

/** Synthetic accounts in the separate E2E database. Never real people, never production. */
export function credentials(account: Account): Credential {
  const json = process.env["E2E_CREDENTIALS_JSON"];
  if (!json) throw new Error("Set E2E_CREDENTIALS_JSON to the synthetic accounts (see e2e/README.md).");
  const all = JSON.parse(json) as Record<Account, Credential>;
  return all[account];
}

export const COPY = {
  ar: { signIn: "تسجيل الدخول إلى عصب", submit: "دخول", useEmail: "استخدم البريد الإلكتروني", email: "البريد الإلكتروني", phone: "رقم الجوال", continue: "متابعة", password: "كلمة المرور", signOut: "تسجيل الخروج", menu: "القائمة", nav: "القائمة الرئيسية", failed: "بيانات الدخول غير صحيحة", signedOut: "سجّلت الخروج", sessionEnded: "انتهت جلستك", forgot: "نسيت كلمة المرور؟", usePassword: "استخدم كلمة المرور بدلًا من ذلك", emailSubmit: "المتابعة بالبريد الإلكتروني", withPhone: "المتابعة برقم الجوال", google: "المتابعة باستخدام Google", or: "أو", backToEmail: "تسجيل الدخول برمز البريد الإلكتروني" },
  en: { signIn: "Sign in to 3asb", submit: "Sign in", useEmail: "Use email instead", email: "Email", phone: "Mobile number", continue: "Continue", password: "Password", signOut: "Sign out", menu: "Menu", nav: "Main", failed: "The sign-in details are incorrect", signedOut: "You've signed out", sessionEnded: "Your session has ended", forgot: "Forgot password?", usePassword: "Use password instead", emailSubmit: "Continue with email", withPhone: "Continue with mobile number", google: "Continue with Google", or: "or", backToEmail: "Sign in with an email code" },
} as const;

/** Starts the page in a language, as the user's own saved choice (FD-16). */
export async function useLocale(page: Page, locale: Locale): Promise<void> {
  await page.addInitScript((value) => window.localStorage.setItem("3asb.locale", value), locale);
}

/**
 * A password with an email address. The first screen is the mobile number and the email
 * step has no link to the password, so the fallback is opened by its address
 * (?step=password, the rest of the search kept): "Use email instead" → email → Continue.
 * Sends nothing to the server.
 */
export async function enterEmail(page: Page, locale: Locale, email: string): Promise<void> {
  const copy = COPY[locale];
  const url = new URL(page.url());
  url.searchParams.set("step", "password");
  await page.goto(url.pathname + url.search);
  await page.getByRole("button", { name: copy.useEmail }).click();
  await page.getByRole("textbox", { name: copy.email }).fill(email);
  await page.getByRole("button", { name: copy.continue, exact: true }).click();
  await expect(page.getByLabel(copy.password, { exact: true })).toBeVisible();
}

/** Step two: the password, then Sign in. */
export async function enterPassword(page: Page, locale: Locale, password: string): Promise<void> {
  const copy = COPY[locale];
  await page.getByLabel(copy.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: copy.submit, exact: true }).click();
}

export async function signIn(page: Page, locale: Locale, account: Account): Promise<void> {
  const { login, password } = credentials(account);
  const copy = COPY[locale];
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { level: 1, name: copy.signIn })).toBeVisible();
  await enterEmail(page, locale, login);
  await enterPassword(page, locale, password);
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(copy.signIn);
}

/** The synthetic business seed_synthetic.rb creates; anything else means the wrong database. */
export const SYNTHETIC_BUSINESS = "3asb E2E Synthetic Co.";

/** WCAG 2.2 A/AA through axe. Returns violations so a failure lists them. */
export async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")) }));
}

/** Where screenshots are written (the owner's review folder by default). */
export const SCREENSHOT_DIR = process.env["E2E_SCREENSHOT_DIR"] ?? "test-results/screenshots";
