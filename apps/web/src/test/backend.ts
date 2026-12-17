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
}

export const backend: FakeBackend = { signedIn: false, me: meContext(), csrfToken: "T0", log: [], writeTokens: [], bodies: [] };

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
  http.get("*/api/v1/me", () => {
    backend.log.push("GET /api/v1/me");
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
    write("/api/v1/registration_requests/verify", (body) =>
      body["otp_code"] === TEST_OTP_CODE ? HttpResponse.json(standardSuccess({ status: "submitted" }), { status: 202 }) : otpFailure("invalid"),
    ),
  ];
}

export { otpFailure };

export const server = setupServer(...handlers);
