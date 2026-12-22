/**
 * The one Work Pulse client for the web app: the vendored, unmodified client
 * (FD-04) with the CSRF token held in memory only (architecture §6.1), plus the
 * phone realm header while a phone sign-in is in use (./authRealm).
 */
import { createWorkPulseClient, fetchCsrfToken } from "@3asb/api/web";
import { ApiError, fromFetchResult, type ApiResult, type EnvelopeData, type FetchResultLike } from "@3asb/core";
import { authRealmMiddleware } from "./authRealm";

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

let csrfToken: string | null = null;

/**
 * The session's CSRF token. Never written to storage. It rotates at sign-in, so
 * it is read again after login and after another tab signs in.
 */
export const csrf = {
  current(): string | null {
    return csrfToken;
  },
  clear(): void {
    csrfToken = null;
  },
  async refresh(): Promise<string> {
    let token: string | null;
    try {
      token = await fetchCsrfToken(sameOrigin());
    } catch (cause) {
      throw new NetworkError(cause);
    }
    // getCsrfToken documents its data only in prose (CG-001); the vendored client
    // reads data.csrf_token. A missing token is a broken contract, not a retry case.
    if (!token) throw new ApiError({ status: 200, code: "internal_error", message: "", contract: "unparsed" });
    csrfToken = token;
    return token;
  },
  async ensure(): Promise<string> {
    return csrfToken ?? csrf.refresh();
  },
};

let client: ReturnType<typeof createWorkPulseClient> | undefined;

/**
 * The client, created on first use. openapi-fetch keeps the `fetch` it finds at
 * creation, so creating it lazily lets test mocks (MSW) patch `fetch` first.
 */
export function api(): ReturnType<typeof createWorkPulseClient> {
  if (!client) {
    client = createWorkPulseClient({ baseUrl: sameOrigin(), csrfToken: () => csrfToken });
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
