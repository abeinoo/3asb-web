/**
 * Synthetic test data, typed against the pinned contract so a mock cannot drift
 * from it (architecture §8). No real person, business or credential.
 */
import type { components, MeContext } from "@3asb/api";

type Schemas = components["schemas"];

export const TEST_LOGIN = "owner@example.test";
export const TEST_PASSWORD = "synthetic-password-1";
/** The same synthetic account's mobile, as the sign-in screen sends it: Egypt + "010 1234 5678". */
export const TEST_PHONE_LOGIN = "+201012345678";
export const TEST_OTP_CODE = "246810";
export const TEST_INVITE_TOKEN = "synthetic-invite-token";
/** A stand-in Google ID token: opaque to the UI, accepted by the fake backend for a linked account. */
export const TEST_GOOGLE_ID_TOKEN = "synthetic-google-id-token";

export function meContext(overrides: { permissions?: string[]; role?: "owner" | "staff"; preferredLocale?: "ar" | "en" | null } = {}): MeContext {
  return {
    user: {
      id: 101,
      first_name: "Mona",
      last_name: "Test",
      full_name: "Mona Test",
      email: TEST_LOGIN,
      phone_number: null,
      preferred_locale: overrides.preferredLocale ?? null,
      active: true,
      owner: overrides.role !== "staff",
    },
    employee: { employee_code: "E-0001", job_title: null, department: null, hire_date: null, current_branch: null },
    business: {
      id: 1,
      name: "Synthetic Trading Co.",
      timezone: "Africa/Cairo",
      default_locale: "ar",
      currency: "EGP",
      business_day_start_hour: 4,
      business_date: "2026-12-16",
    },
    access: {
      role: overrides.role ?? "owner",
      assigned_role: overrides.role === "staff" ? { id: 7, name: "Cashier" } : null,
      permissions: overrides.permissions ?? ["manage_branches", "manage_settings", "manage_holidays", "view_employees", "manage_employees"],
      scopes: {},
      branches: [
        { id: 1, name: "Main branch", active: true },
        { id: 2, name: "Second branch", active: true },
      ],
      self_service: {},
    },
    session: { realm: "cookie", locale: "ar" },
    features: {},
  } satisfies Schemas["MeContext"];
}

export function standardSuccess<T>(data: T, requestId = "req-ok"): Schemas["StandardSuccess"] & { data: T } {
  return { success: true, data, meta: {}, request_id: requestId };
}

export function standardError(
  code: Schemas["StandardError"]["error"]["code"],
  requestId = "req-err",
  details: Schemas["StandardError"]["error"]["details"] = [],
): Schemas["StandardError"] {
  return { success: false, error: { code, message: `server text for ${code}`, details }, request_id: requestId, message: `server text for ${code}`, errors: [] };
}

/** An OtpChallenge body (fields named only in the contract's prose, CG-001). */
export function otpChallenge(token: string, overrides: Record<string, unknown> = {}) {
  return standardSuccess({
    challenge_token: token,
    channel: "sms",
    destination_hint: "+20 ••• ••• ••78",
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    resend_available_at: new Date(Date.now() - 1_000).toISOString(),
    resends_remaining: 3,
    ...overrides,
  });
}

export function legacyError(message: string): Schemas["LegacyError"] {
  return { success: false, message, errors: [message] };
}

export function loginUser(): Schemas["LegacySuccess"] & { data: Schemas["LoginUser"] } {
  return { success: true, data: { id: 101, first_name: "Mona", last_name: "Test", email: TEST_LOGIN, role: "owner", permissions: [] } };
}
