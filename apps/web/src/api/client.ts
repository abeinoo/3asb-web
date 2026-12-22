/**
 * The one Work Pulse client for the web app: the vendored, unmodified client
 * (FD-04) with the CSRF token held in memory only (architecture §6.1), plus the
 * phone realm header and the phone session's own CSRF token while a phone sign-in
 * is in use (./authRealm).
 */
import { createWorkPulseClient, fetchCsrfToken } from "@3asb/api/web";
import { ApiError, fromFetchResult, unwrap, type ApiResult, type ApiSuccess, type EnvelopeData, type FetchResultLike } from "@3asb/core";
import { authRealm, authRealmMiddleware, PHONE_REALM } from "./authRealm";

/**
 * Same origin: the browser calls /api on the page's own origin (FD-32). In production nginx on
 * 3asb.com passes /api to Rails; in development Vite proxies it. Never a cross-origin API host.
 */
function sameOrigin(): string {
  return window.location.origin;
}

/** The request never reached the server, or no response came back (offline, DNS, proxy down). */
export class NetworkError extends Error {
  override readonly name = "NetworkError";
  constructor(cause: unknown) {
    super("The server could not be reached.", { cause });
  }
}

/**
 * Which session a token belongs to: the Rails cookie session (`GET /auth/csrf`) or
 * the phone API session (`POST /auth/phone_otp/session`, `GET /auth/phone_otp/csrf`).
 * The phone realm accepts only its own token on writes (Work Pulse phone_otp_sign_in.md §8.11).
 */
type TokenKind = "session" | "phone";

let held: { token: string; kind: TokenKind } | null = null;

function realmKind(): TokenKind {
  return authRealm.current() === PHONE_REALM ? "phone" : "session";
}

async function fetchSessionToken(): Promise<string> {
  let token: string | null;
  try {
    token = await fetchCsrfToken(sameOrigin());
  } catch (cause) {
    throw new NetworkError(cause);
  }
  // getCsrfToken documents its data only in prose (CG-001); the vendored client
  // reads data.csrf_token. A missing token is a broken contract, not a retry case.
  if (!token) throw new ApiError({ status: 200, code: "internal_error", message: "", contract: "unparsed" });
  return token;
}

/** data.csrf_token of a phone session answer; a missing token is a broken contract. */
export function readCsrfToken(success: ApiSuccess<unknown>): string {
  const data = success.data;
  const token = typeof data === "object" && data !== null ? (data as Record<string, unknown>)["csrf_token"] : undefined;
  if (typeof token !== "string" || token === "") {
    throw new ApiError({ status: success.status, code: "internal_error", message: "", requestId: success.requestId, contract: "unparsed" });
  }
  return token;
}

/** GET /auth/phone_otp/csrf, with the realm header (a 401 means the phone session has ended). */
async function fetchPhoneToken(): Promise<string> {
  return readCsrfToken(unwrap(await call(() => api().GET("/api/v1/auth/phone_otp/csrf"))));
}

async function load(kind: TokenKind): Promise<string> {
  const token = kind === "phone" ? await fetchPhoneToken() : await fetchSessionToken();
  held = { token, kind };
  return token;
}

/**
 * The CSRF token, in memory only, never in storage. It rotates at sign-in, so it
 * is read again after login and after another tab signs in.
 *
 * refresh() and ensure() follow the realm: the phone session's token while a phone
 * sign-in is in use, otherwise the Rails session's. The sign-in and onboarding
 * steps are public actions, which keep the Rails session's own CSRF check whatever
 * the realm: they use refreshForSignIn() and ensureForSignIn().
 */
export const csrf = {
  current(): string | null {
    return held?.token ?? null;
  },
  clear(): void {
    held = null;
  },
  /** The phone session's token from its sign-in answer. */
  adoptPhone(token: string): void {
    held = { token, kind: "phone" };
  },
  async refresh(): Promise<string> {
    return load(realmKind());
  },
  async ensure(): Promise<string> {
    const kind = realmKind();
    return held?.kind === kind ? held.token : load(kind);
  },
  async refreshForSignIn(): Promise<string> {
    return load("session");
  },
  async ensureForSignIn(): Promise<string> {
    return held?.kind === "session" ? held.token : load("session");
  },
};

let client: ReturnType<typeof createWorkPulseClient> | undefined;

/**
 * The client, created on first use. openapi-fetch keeps the `fetch` it finds at
 * creation, so creating it lazily lets test mocks (MSW) patch `fetch` first.
 */
export function api(): ReturnType<typeof createWorkPulseClient> {
  if (!client) {
    client = createWorkPulseClient({ baseUrl: sameOrigin(), csrfToken: () => held?.token ?? null });
    // Added here, not in the vendored client (FD-04): names the phone realm while it is set (./authRealm).
    client.use(authRealmMiddleware);
  }
  return client;
}

/** Runs one client call and normalises it (architecture §5.2); a failed fetch becomes a NetworkError. */
export async function call<Body>(request: () => Promise<FetchResultLike<Body>>): Promise<ApiResult<EnvelopeData<Body>>> {
  let result: FetchResultLike<Body>;
  try {
    result = await request();
  } catch (cause) {
    throw new NetworkError(cause);
  }
  return fromFetchResult(result);
}
