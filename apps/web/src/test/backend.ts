/**
 * A fake Work Pulse for component tests: the session, CSRF rotation and the
 * response shapes follow the pinned contract and architecture §6.1. Real CSRF
 * and cookie behaviour is proven only by the Playwright suite against Rails.
 */
import type { MeContext } from "@3asb/api";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  legacyError,
  loginUser,
  meContext,
  otpChallenge,
  standardError,
  standardSuccess,
  TEST_GOOGLE_ID_TOKEN,
  TEST_INVITE_TOKEN,
  TEST_LOGIN,
  TEST_OTP_CODE,
  TEST_PASSWORD,
  TEST_PHONE_LOGIN,
} from "./fixtures";

export interface FakeBackend {
  signedIn: boolean;
  me: MeContext;
  csrfToken: string;
  /** Every request seen, as "METHOD /path". */
  log: string[];
  /** The X-CSRF-Token header of each write, in order. */
  writeTokens: (string | null)[];
  /** The JSON body of each write, keyed "METHOD /path", latest last. */
  bodies: { route: string; body: unknown }[];
  /** Google Sign-In on this server; off, every Google endpoint answers 404 (G-6). */
  googleEnabled: boolean;
  /** Nonces issued, their purpose, and whether each has been used (single-use, as in Work Pulse). */
  googleNonces: Map<string, { used: boolean; purpose?: "sign_in" | "link" }>;
  /**
   * What Work Pulse decides after a VALID Google token (authentication_modernization.md §5–6):
   * "linked" (an existing link), "auto_link" (first sign-in, linked now), an account outcome,
   * or a google.* refusal.
   */
  googleAccount: "linked" | "auto_link" | AccountState | "email_unverified" | "identity_conflict" | "unavailable";
  /** Email one-time-code sign-in on this server (config/authentication.yml email_otp); off → 404. */
  emailOtpEnabled: boolean;
  /** The account state behind each proven address; an address not listed has no account. */
  emailAccounts: Map<string, "ok" | AccountState>;
  /** Live email sign-in challenges by token. */
  emailChallenges: Map<string, EmailChallenge>;
  /** Waits before the 1st, 2nd and 3rd resend, in seconds (Work Pulse: 60, 120, 300). */
  emailCooldowns: [number, number, number];
  /**
   * Phone one-time-code sign-in offered on this server. Off (the default, as on every real
   * server until the owner switches it on), every phone sign-in step answers 404.
   */
  phoneOtpEnabled: boolean;
  /**
   * Numbers that may sign in by phone. Every number gets the same 202 and a real code
   * (Work Pulse phone_otp_sign_in.md §2.12); after a valid code any other number is
   * answered with its account outcome (phoneAccountStates, default no_account).
   */
  phoneAccounts: Set<string>;
  /** The account outcome of a number that cannot sign in by phone, after a valid code. */
  phoneAccountStates: Map<string, AccountState>;
  /** Live phone challenges by token. */
  phoneChallenges: Map<string, PhoneChallenge>;
  /** The phone API session (the phone cookie): independent of the Rails session above. */
  phoneSignedIn: boolean;
  /** The phone session's own CSRF token (an HMAC in Work Pulse). */
  phoneCsrfToken: string;
  /** Requests that named the phone realm (X-WorkPulse-Auth-Realm), as "METHOD /path". */
  realmRequests: string[];
}

export interface PhoneChallenge {
  phone: string;
  /** The code that works now; a resend replaces it, so earlier codes stop working. */
  code: string;
  resends: number;
  attempts: number;
  consumed: boolean;
}

export type AccountState = "no_account" | "account_inactive" | "account_pending_activation" | "account_unavailable";

export interface EmailChallenge {
  email: string;
  resends: number;
  attempts: number;
  consumed: boolean;
  expiresAt: number;
  resendAvailableAt: number;
}

/** New phone codes issued by resends since the last reset: each resend's code differs. */
let phoneCodesIssued = 0;

export const backend: FakeBackend = {
  signedIn: false,
  me: meContext(),
  csrfToken: "T0",
  log: [],
  writeTokens: [],
  bodies: [],
  googleEnabled: true,
  googleNonces: new Map(),
  googleAccount: "linked",
  emailOtpEnabled: true,
  emailAccounts: new Map([[TEST_LOGIN, "ok"]]),
  emailChallenges: new Map(),
  emailCooldowns: [60, 120, 300],
  phoneOtpEnabled: false,
  phoneAccounts: new Set([TEST_PHONE_LOGIN]),
  phoneAccountStates: new Map(),
  phoneChallenges: new Map(),
  phoneSignedIn: false,
  phoneCsrfToken: "P1",
  realmRequests: [],
};

let rotation = 0;
function rotate(): void {
  rotation += 1;
  backend.csrfToken = `T${rotation}`;
}

export function resetBackend(state: Partial<Pick<FakeBackend, "signedIn" | "me">> = {}): void {
  rotation = 0;
  backend.signedIn = state.signedIn ?? false;
  backend.me = state.me ?? meContext();
  backend.csrfToken = "T0";
  backend.log = [];
  backend.writeTokens = [];
  backend.bodies = [];
  backend.googleEnabled = true;
  backend.googleNonces = new Map();
  backend.googleAccount = "linked";
  backend.emailOtpEnabled = true;
  backend.emailAccounts = new Map([[TEST_LOGIN, "ok"]]);
  backend.emailChallenges = new Map();
  backend.emailCooldowns = [60, 120, 300];
  backend.phoneOtpEnabled = false;
  backend.phoneAccounts = new Set([TEST_PHONE_LOGIN]);
  backend.phoneAccountStates = new Map();
  backend.phoneChallenges = new Map();
  backend.phoneSignedIn = false;
  backend.phoneCsrfToken = "P1";
  backend.realmRequests = [];
  phoneCodesIssued = 0;
}

const REALM_HEADER = "x-workpulse-auth-realm";

/**
 * Api::PhoneCookieRealm in short: a request that names the realm, or carries the phone
 * cookie, is answered only by the phone session; without it, 401 auth.api_session_ended,
 * never the Rails session (Work Pulse docs/api/authentication.md §1e).
 */
function inPhoneRealm(request: Request): boolean {
  const named = request.headers.get(REALM_HEADER) !== null;
  if (named) backend.realmRequests.push(`${request.method} ${new URL(request.url).pathname}`);
  return named || backend.phoneSignedIn;
}

const phoneSessionEnded = () =>
  HttpResponse.json(standardError("unauthenticated", "req-api-session-ended", [{ code: "auth.api_session_ended" }]), { status: 401 });

function phoneMe(): MeContext {
  return { ...backend.me, session: { ...backend.me.session, realm: "api_cookie" } };
}

const csrfOk = (request: Request) => {
  const token = request.headers.get("x-csrf-token");
  backend.writeTokens.push(token);
  return token === backend.csrfToken;
};

export const handlers = [
  http.get("*/api/v1/auth/csrf", () => {
    backend.log.push("GET /api/v1/auth/csrf");
    return HttpResponse.json(standardSuccess({ csrf_token: backend.csrfToken, header: "X-CSRF-Token", param: "authenticity_token" }));
  }),
  http.post("*/api/v1/auth/login", async ({ request }) => {
    backend.log.push("POST /api/v1/auth/login");
    if (!csrfOk(request)) return HttpResponse.json(legacyError("csrf refused"), { status: 403 });
    const body = (await request.json()) as { login?: string; password?: string };
    backend.bodies.push({ route: "POST /api/v1/auth/login", body });
    if ((body.login !== TEST_LOGIN && body.login !== TEST_PHONE_LOGIN) || body.password !== TEST_PASSWORD) {
      return HttpResponse.json(legacyError("Invalid login or password"), { status: 401 });
    }
    backend.signedIn = true;
    rotate(); // the token rotates at sign-in
    return HttpResponse.json(loginUser());
  }),
  http.get("*/api/v1/me", ({ request }) => {
    backend.log.push("GET /api/v1/me");
    if (inPhoneRealm(request)) return backend.phoneSignedIn ? HttpResponse.json(standardSuccess(phoneMe(), "req-me")) : phoneSessionEnded();
    if (!backend.signedIn) return HttpResponse.json(standardError("unauthenticated"), { status: 401 });
    return HttpResponse.json(standardSuccess(backend.me, "req-me"));
  }),
  http.delete("*/api/v1/auth/logout", ({ request }) => {
    backend.log.push("DELETE /api/v1/auth/logout");
    if (!csrfOk(request)) return HttpResponse.json(legacyError("csrf refused"), { status: 403 });
    if (!backend.signedIn) return HttpResponse.json({ error: "You need to sign in or sign up before continuing." }, { status: 401 });
    backend.signedIn = false;
    return HttpResponse.json({ success: true, data: {} });
  }),
  ...onboardingHandlers(),
  ...googleHandlers(),
  ...emailOtpHandlers(),
  ...phoneOtpHandlers(),
  ...businessJoinHandlers(),
];

/** A standard-envelope write with CSRF, logging and the body recorded. */
function write(path: string, respond: (body: Record<string, unknown>) => Response) {
  return http.post(`*${path}`, async ({ request }) => {
    const route = `POST ${path}`;
    backend.log.push(route);
    if (!csrfOk(request)) return HttpResponse.json(legacyError("csrf refused"), { status: 403 });
    const body = (await request.json()) as Record<string, unknown>;
    backend.bodies.push({ route, body });
    return respond(body);
  });
}

const otpFailure = (reason: string, status = 422) =>
  HttpResponse.json(standardError(status === 429 ? "rate_limited" : "business_rule_violation", "req-otp", [{ code: `otp.${reason}` }]), {
    status,
  });

/**
 * Activation and registration as the contract describes them: startActivation
 * answers 202 for every identifier; codes and tokens are synthetic.
 */
function onboardingHandlers() {
  return [
    write("/api/v1/auth/activation", () => HttpResponse.json(otpChallenge("act-challenge"), { status: 202 })),
    write("/api/v1/auth/activation/resend", () => HttpResponse.json(otpChallenge("act-challenge-2"), { status: 202 })),
    write("/api/v1/auth/activation/verify", (body) =>
      body["otp_code"] === TEST_OTP_CODE
        ? HttpResponse.json(standardSuccess({ activation_token: "act-grant", expires_at: new Date().toISOString() }))
        : otpFailure("invalid"),
    ),
    write("/api/v1/auth/activation/complete", (body) => {
      if (body["activation_token"] !== "act-grant") return otpFailure("grant_invalid");
      if (String(body["password"]).length < 8) {
        return HttpResponse.json(
          standardError("validation_failed", "req-422", [{ field: "password", message: "Password is too short (minimum is 8 characters)" }]),
          { status: 422 },
        );
      }
      backend.signedIn = true;
      rotate(); // a new session: the token rotates, as at login
      return HttpResponse.json(standardSuccess({}));
    }),
    write("/api/v1/registration_links/resolve", (body) =>
      body["registration_token"] === TEST_INVITE_TOKEN
        ? HttpResponse.json(standardSuccess({ business_name: "Not read by the UI" }))
        : HttpResponse.json(standardError("not_found", "req-404"), { status: 404 }),
    ),
    write("/api/v1/registration_requests", () => HttpResponse.json(otpChallenge("reg-challenge"), { status: 202 })),
    write("/api/v1/registration_requests/resend", () => HttpResponse.json(otpChallenge("reg-challenge-2"), { status: 202 })),
    ...statusHandlers(),
    write("/api/v1/registration_requests/verify", (body) =>
      body["otp_code"] === TEST_OTP_CODE ? HttpResponse.json(standardSuccess({ status: "submitted" }), { status: 202 }) : otpFailure("invalid"),
    ),
  ];
}

/**
 * The four read-only challenge status operations (Work Pulse PR #292). By default each
 * echoes the caller's token with a settled delivery (nothing to poll); tests that need
 * progress override them with server.use(). The two /me flows need the session, as in
 * Work Pulse: no session → 401.
 */
function statusHandlers() {
  const answer = (body: Record<string, unknown>, overrides: Record<string, unknown> = {}) =>
    HttpResponse.json(otpChallenge(String(body["challenge_token"]), { delivery_state: "delivered", delivery_channel: "sms", ...overrides }));
  const signedIn = (respond: (body: Record<string, unknown>) => Response) => (body: Record<string, unknown>) =>
    backend.signedIn ? respond(body) : HttpResponse.json(standardError("unauthenticated", "req-401"), { status: 401 });
  return [
    // Activation never discloses progress: always "queued" on the channel asked for.
    write("/api/v1/auth/activation/status", (body) => answer(body, { delivery_state: "queued", delivery_channel: "sms" })),
    write("/api/v1/registration_requests/status", (body) => answer(body)),
    write("/api/v1/me/contact_verifications/status", signedIn((body) => answer(body))),
    write("/api/v1/me/contact_changes/status", signedIn((body) => answer(body))),
  ];
}

/**
 * Google Sign-In as docs/api/google-sign-in-integration.md describes it: 404 while
 * off; a single-use sign-in nonce; CSRF on both writes; one opaque 401 for every
 * refusal; on success the session starts, the CSRF token rotates, and data.user is
 * the /auth/login payload. The real ID-token verification is Work Pulse's; here only
 * TEST_GOOGLE_ID_TOKEN stands for "a valid token of a linked account".
 */
function googleHandlers() {
  const off = () => HttpResponse.json(standardError("not_found", "req-404"), { status: 404 });
  return [
    write("/api/v1/auth/google/nonce", (body) => {
      if (!backend.googleEnabled) return off();
      const purpose = body["purpose"];
      if (purpose !== "sign_in" && purpose !== "link") return HttpResponse.json(standardError("bad_request", "req-400"), { status: 400 });
      // A link nonce needs the session and is bound to its user.
      if (purpose === "link" && !backend.signedIn) return HttpResponse.json(standardError("unauthenticated", "req-401"), { status: 401 });
      const nonce = `synthetic-${purpose === "link" ? "link-" : ""}nonce-${backend.googleNonces.size + 1}`;
      backend.googleNonces.set(nonce, { used: false, purpose });
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      return HttpResponse.json(standardSuccess({ nonce, purpose, expires_at: expiresAt }, "req-nonce"), { status: 201 });
    }),
    write("/api/v1/auth/google/session", (body) => {
      if (!backend.googleEnabled) return off();
      // As SignIn#call: the nonce must be live and unused, and it is consumed only once the token verifies.
      const nonce = backend.googleNonces.get(String(body["nonce"]));
      const verified = nonce !== undefined && !nonce.used && body["id_token"] === TEST_GOOGLE_ID_TOKEN;
      if (verified) nonce.used = true;
      if (!verified) {
        return HttpResponse.json(
          { ...standardError("unauthenticated", "req-401"), error: { code: "unauthenticated", message: "Invalid credentials", details: [] } },
          { status: 401 },
        );
      }
      // After a valid token Work Pulse decides; only "linked" and "auto_link" sign in (no code either way).
      const decision = backend.googleAccount;
      if (decision === "email_unverified") return googleFailure("business_rule_violation", "email_unverified", 422);
      if (decision === "identity_conflict") return googleFailure("conflict", "identity_conflict", 409);
      if (decision === "unavailable") {
        return HttpResponse.json(standardError("service_unavailable", "req-503", [{ code: "google.unavailable" }]), {
          status: 503,
          headers: { "Retry-After": "30" },
        });
      }
      if (decision !== "linked" && decision !== "auto_link") return accountOutcomeResponse(decision);
      backend.signedIn = true;
      rotate(); // the token rotates at sign-in, as for the password login
      return HttpResponse.json(standardSuccess({ user: loginUser().data }, "req-google"));
    }),
  ];
}

const googleFailure = (code: "business_rule_violation" | "conflict" | "not_found", reason: string, status: number) =>
  HttpResponse.json(standardError(code, `req-${reason}`, [{ code: `google.${reason}` }]), { status });

export { otpFailure };

export const server = setupServer(...handlers);

/** Work Pulse's AccountOutcomes::NEXT_STEPS, as sent in details[0].next_steps. */
const NEXT_STEPS: Record<AccountState, { action: string; available?: boolean; requires?: string }[]> = {
  no_account: [
    { action: "join_workspace", available: true, requires: "registration_link" },
    { action: "create_workspace", available: false },
  ],
  account_pending_activation: [{ action: "activate_account", available: true }],
  account_inactive: [{ action: "contact_administrator", available: true }],
  account_unavailable: [{ action: "contact_administrator", available: true }],
};

function accountOutcomeResponse(state: AccountState) {
  const body = standardError("business_rule_violation", `req-${state}`, [{ code: `auth.${state}` }]);
  // next_steps is documented in prose only, not in the StandardError schema (CG-012).
  const details = [{ code: `auth.${state}`, next_steps: NEXT_STEPS[state] }];
  return HttpResponse.json({ ...body, error: { ...body.error, details } }, { status: 422 });
}

function emailChallengeBody(token: string, challenge: EmailChallenge) {
  return standardSuccess(
    {
      challenge_token: token,
      channel: "email",
      delivery_channel: "email",
      delivery_state: "queued",
      destination_hint: "o•••@example.test",
      expires_at: new Date(challenge.expiresAt).toISOString(),
      resend_available_at: new Date(challenge.resendAvailableAt).toISOString(),
      resends_remaining: 3 - challenge.resends,
    },
    "req-email-otp",
  );
}

/**
 * Email one-time-code sign-in as EmailOtpsController does it: 404 while off; 202
 * with the same shape for every address (no account is looked up); 5-minute codes,
 * resend cooldowns 60/120/300 s (429 otp.cooldown with Retry-After), 3 resends,
 * 5 attempts then otp.locked, single use; after a valid code the account decides:
 * a session (CSRF rotates, data.user) or a 422 auth.<outcome> with next_steps.
 */
function emailOtpHandlers() {
  const off = () => HttpResponse.json(standardError("not_found", "req-404"), { status: 404 });
  const challengeFor = (body: Record<string, unknown>) => {
    const token = String(body["challenge_token"] ?? "");
    const challenge = backend.emailChallenges.get(token);
    return challenge && !challenge.consumed && challenge.expiresAt > Date.now() - 30 * 60_000 ? { token, challenge } : null;
  };
  return [
    write("/api/v1/auth/email_otp", (body) => {
      if (!backend.emailOtpEnabled) return off();
      const email = String(body["email"] ?? "").trim().toLowerCase();
      if (!email.includes("@")) return otpFailure("invalid_destination");
      const token = `email-challenge-${backend.emailChallenges.size + 1}`;
      const now = Date.now();
      const challenge: EmailChallenge = {
        email,
        resends: 0,
        attempts: 0,
        consumed: false,
        expiresAt: now + 5 * 60_000,
        resendAvailableAt: now + backend.emailCooldowns[0] * 1000,
      };
      backend.emailChallenges.set(token, challenge);
      return HttpResponse.json(emailChallengeBody(token, challenge), { status: 202 });
    }),
    write("/api/v1/auth/email_otp/resend", (body) => {
      if (!backend.emailOtpEnabled) return off();
      const found = challengeFor(body);
      if (!found) return otpFailure("not_found");
      const { token, challenge } = found;
      const now = Date.now();
      if (now < challenge.resendAvailableAt) {
        const wait = Math.ceil((challenge.resendAvailableAt - now) / 1000);
        return HttpResponse.json(standardError("rate_limited", "req-cooldown", [{ code: "otp.cooldown" }]), {
          status: 429,
          headers: { "Retry-After": String(wait) },
        });
      }
      if (challenge.resends >= 3) return otpFailure("resend_limit");
      challenge.resends += 1;
      challenge.attempts = 0;
      challenge.expiresAt = now + 5 * 60_000;
      challenge.resendAvailableAt = now + (backend.emailCooldowns[challenge.resends] ?? 300) * 1000;
      return HttpResponse.json(emailChallengeBody(token, challenge), { status: 202 });
    }),
    write("/api/v1/auth/email_otp/session", (body) => {
      if (!backend.emailOtpEnabled) return off();
      const found = challengeFor(body);
      if (!found) return otpFailure("not_found");
      const { challenge } = found;
      if (challenge.attempts >= 5) return otpFailure("locked");
      if (Date.now() >= challenge.expiresAt) return otpFailure("expired");
      if (body["otp_code"] !== TEST_OTP_CODE) {
        challenge.attempts += 1;
        return otpFailure(challenge.attempts >= 5 ? "locked" : "invalid");
      }
      challenge.consumed = true; // single use, whatever follows
      const state = backend.emailAccounts.get(challenge.email) ?? "no_account";
      if (state !== "ok") return accountOutcomeResponse(state);
      backend.signedIn = true;
      rotate(); // a new session: the token rotates, as at login
      return HttpResponse.json(standardSuccess({ user: loginUser().data }, "req-email-session"));
    }),
    // The mobile token realm: the web app must never call it.
    http.post("*/api/v1/auth/email_otp/tokens", () => {
      backend.log.push("POST /api/v1/auth/email_otp/tokens");
      return HttpResponse.json(standardError("bad_request", "req-wrong-realm"), { status: 400 });
    }),
  ];
}

/**
 * Phone one-time-code sign-in as PhoneOtpsController does it: 404 while not offered;
 * 202 with the same shape for every number, eligible or not, and masked delivery
 * (CG-011-D1); a session only for a known number and its current code. Its own CSRF
 * token comes back with the session. No Rails session token is involved (D-3).
 */
function phoneOtpHandlers() {
  const notOffered = () => HttpResponse.json(standardError("not_found", "req-phone-404"), { status: 404 });
  const challengeBody = (token: string) =>
    otpChallenge(token, { channel: "whatsapp", delivery_channel: "whatsapp", delivery_state: "queued" });
  const newCode = () => String(Number(TEST_OTP_CODE) + phoneCodesIssued).padStart(6, "0");
  const phoneWrite = (path: string, respond: (body: Record<string, unknown>, request: Request) => Response | Promise<Response>) =>
    http.post(`*${path}`, async ({ request }) => {
      const route = `POST ${path}`;
      backend.log.push(route);
      inPhoneRealm(request);
      backend.writeTokens.push(request.headers.get("x-csrf-token"));
      const body = (await request.json()) as Record<string, unknown>;
      backend.bodies.push({ route, body });
      if (!backend.phoneOtpEnabled) return notOffered();
      return respond(body, request);
    });

  return [
    phoneWrite("/api/v1/auth/phone_otp", (body) => {
      const token = `phone-challenge-${backend.phoneChallenges.size + 1}`;
      backend.phoneChallenges.set(token, { phone: String(body["phone"]), code: newCode(), resends: 0, attempts: 0, consumed: false });
      return HttpResponse.json(challengeBody(token), { status: 202 });
    }),
    phoneWrite("/api/v1/auth/phone_otp/resend", (body) => {
      const challenge = backend.phoneChallenges.get(String(body["challenge_token"]));
      if (!challenge || challenge.consumed) return otpFailure("not_found");
      if (challenge.resends >= 3) return otpFailure("resend_limit");
      challenge.resends += 1;
      phoneCodesIssued += 1;
      challenge.code = newCode(); // the previous code stops working
      return HttpResponse.json(challengeBody(String(body["challenge_token"])), { status: 202 });
    }),
    phoneWrite("/api/v1/auth/phone_otp/session", (body) => {
      const challenge = backend.phoneChallenges.get(String(body["challenge_token"]));
      if (!challenge || challenge.consumed) return otpFailure("not_found");
      if (challenge.attempts >= 5) return otpFailure("locked");
      if (body["otp_code"] !== challenge.code) {
        challenge.attempts += 1;
        return otpFailure("invalid");
      }
      challenge.consumed = true; // single use, whatever follows
      // Only after a valid code does the answer depend on the account (§2.12).
      if (!backend.phoneAccounts.has(challenge.phone)) {
        return accountOutcomeResponse(backend.phoneAccountStates.get(challenge.phone) ?? "no_account");
      }
      backend.phoneSignedIn = true;
      return HttpResponse.json(standardSuccess({ user: loginUser().data, csrf_token: backend.phoneCsrfToken }, "req-phone-session"));
    }),
    http.get("*/api/v1/auth/phone_otp/csrf", ({ request }) => {
      backend.log.push("GET /api/v1/auth/phone_otp/csrf");
      inPhoneRealm(request);
      if (!backend.phoneSignedIn) return backend.phoneOtpEnabled ? phoneSessionEnded() : notOffered();
      return HttpResponse.json(standardSuccess({ csrf_token: backend.phoneCsrfToken }));
    }),
    http.delete("*/api/v1/auth/phone_otp/session", ({ request }) => {
      backend.log.push("DELETE /api/v1/auth/phone_otp/session");
      inPhoneRealm(request);
      const token = request.headers.get("x-csrf-token");
      backend.writeTokens.push(token);
      if (!backend.phoneSignedIn) return HttpResponse.json(standardSuccess({ ended: null }));
      if (token !== backend.phoneCsrfToken) return HttpResponse.json(standardError("forbidden", "req-phone-403"), { status: 403 });
      backend.phoneSignedIn = false;
      return HttpResponse.json(standardSuccess({ ended: "phone_api_session" }));
    }),
    // The native token realm: the web app must never call it.
    http.post("*/api/v1/auth/phone_otp/tokens", () => {
      backend.log.push("POST /api/v1/auth/phone_otp/tokens");
      return HttpResponse.json(standardError("bad_request", "req-wrong-realm"), { status: 400 });
    }),
  ];
}

/**
 * The public business directory and self-service join requests (Work Pulse
 * 2026-12-25), in short: a name search over DIRECTORY with page-number
 * pagination; validate / verify check the employee fields the way Work Pulse
 * names its errors (field + code); verify is multipart and needs both ID photos.
 * A business that isn't accepting requests answers otp.unavailable.
 */
export const DIRECTORY = [
  { id: "biz-nile", name: "Nile Bakery", branch_count: 3, accepting_requests: true, logo_url: null },
  { id: "biz-delta", name: "Delta Bakery", branch_count: 1, accepting_requests: false, logo_url: null },
  ...Array.from({ length: 22 }, (_, index) => ({
    id: `biz-chain-${index + 1}`,
    name: `Chain Store ${String(index + 1).padStart(2, "0")}`,
    branch_count: index,
    accepting_requests: true,
    logo_url: null,
  })),
];

const JOIN_REQUIRED = [
  "full_name",
  "national_id",
  "phone_number",
  "date_of_birth",
  "identity_card_expiry_date",
  "emergency_contact_phone",
];

function profileProblems(profile: Record<string, unknown>): { field: string; code: string; message: string }[] {
  const problems: { field: string; code: string; message: string }[] = [];
  for (const field of JOIN_REQUIRED) {
    if (typeof profile[field] !== "string" || profile[field] === "") problems.push({ field, code: "blank", message: "server text" });
  }
  const nationalId = profile["national_id"];
  if (typeof nationalId === "string" && nationalId !== "" && !/^\d{14}$/.test(nationalId)) {
    problems.push({ field: "national_id", code: "invalid_national_id", message: "server text" });
  }
  const name = profile["full_name"];
  if (typeof name === "string" && name !== "" && name.trim().split(/\s+/).length < 2) {
    problems.push({ field: "full_name", code: "needs_two_parts", message: "server text" });
  }
  return problems;
}

const joinInvalid = (details: { field: string; code: string; message: string }[]) =>
  HttpResponse.json(standardError("validation_failed", "req-join-422", details), { status: 422 });

function acceptingBusiness(id: unknown): boolean {
  return DIRECTORY.some((business) => business.id === id && business.accepting_requests);
}

function businessJoinHandlers() {
  return [
    http.get("*/api/v1/business_directory", ({ request }) => {
      backend.log.push("GET /api/v1/business_directory");
      const url = new URL(request.url);
      const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      if (query.length < 2) return joinInvalid([{ field: "q", code: "too_short", message: "server text" }]);
      const page = Number(url.searchParams.get("page") ?? "1");
      const perPage = Number(url.searchParams.get("per_page") ?? "20");
      const matches = DIRECTORY.filter((business) => business.name.toLowerCase().includes(query));
      const totalPages = Math.max(1, Math.ceil(matches.length / perPage));
      return HttpResponse.json({
        ...standardSuccess(matches.slice((page - 1) * perPage, page * perPage)),
        meta: {
          pagination: {
            page,
            per_page: perPage,
            total: matches.length,
            total_pages: totalPages,
            next_page: page < totalPages ? page + 1 : null,
            previous_page: page > 1 ? page - 1 : null,
          },
        },
      });
    }),
    write("/api/v1/business_join_requests/validate", (body) => {
      if (!acceptingBusiness(body["business_id"])) return otpFailure("unavailable");
      const problems = profileProblems((body["profile"] ?? {}) as Record<string, unknown>);
      return problems.length > 0 ? joinInvalid(problems) : HttpResponse.json(standardSuccess({ valid: true }));
    }),
    // Contact verification is off (Work Pulse 2026-12-26): the OTP steps of the directory flow answer 404.
    ...["", "/resend", "/status", "/verify"].map((suffix) =>
      write(`/api/v1/business_join_requests${suffix}`, () => HttpResponse.json(standardError("not_found", "req-join-404"), { status: 404 })),
    ),
    http.post("*/api/v1/business_join_requests/submit", async ({ request }) => {
      const route = "POST /api/v1/business_join_requests/submit";
      backend.log.push(route);
      if (!csrfOk(request)) return HttpResponse.json(legacyError("csrf refused"), { status: 403 });
      const form = await request.formData();
      const body: Record<string, unknown> = {};
      const profile: Record<string, unknown> = {};
      for (const [key, value] of form.entries()) {
        const field = /^profile\[(.+)\]$/.exec(key)?.[1];
        const recorded = typeof value === "string" ? value : { name: value.name, type: value.type, size: value.size };
        if (field) profile[field] = recorded;
        else body[key] = recorded;
      }
      body["profile"] = profile;
      backend.bodies.push({ route, body });
      if (!DIRECTORY.some((business) => business.id === body["business_id"])) {
        return HttpResponse.json(standardError("not_found", "req-join-404"), { status: 404 });
      }
      if (!acceptingBusiness(body["business_id"])) return otpFailure("unavailable");
      const problems = profileProblems(profile);
      for (const side of ["id_front", "id_back"]) {
        if (typeof profile[side] !== "object") problems.push({ field: side, code: "blank", message: "server text" });
      }
      return problems.length > 0 ? joinInvalid(problems) : HttpResponse.json(standardSuccess({ status: "submitted" }), { status: 202 });
    }),
  ];
}
