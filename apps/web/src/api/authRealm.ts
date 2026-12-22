/**
 * Which Work Pulse identity this browser's API requests expect.
 *
 * Work Pulse answers a request that sends `X-WorkPulse-Auth-Realm: api_cookie`
 * only with the phone sign-in cookie: when that cookie is missing or has ended
 * it answers `401 auth.api_session_ended` and never falls back to the HTML
 * session of the same browser, which may belong to another employee
 * (Work Pulse docs/api/authentication.md §1e).
 *
 * The phone cookie ends when the browser closes; the HTML "remember me" cookie
 * does not. So the choice is kept in localStorage, not in memory: after a
 * restart the client must still name the realm. The value is not a secret and
 * not a credential.
 *
 * Contract for the phone sign-in flow (not built yet):
 *   - enterPhone() right after `POST /api/v1/auth/phone_otp/session` succeeds,
 *     before any other request;
 *   - leave() after the phone logout, and after a successful sign-in by any
 *     other method;
 *   - never leave() on `401 auth.api_session_ended`: show the sign-in screen
 *     instead, so that no request is made as somebody else.
 * Nothing calls enterPhone() yet, so no request sends the header today.
 */
export const AUTH_REALM_HEADER = "X-WorkPulse-Auth-Realm";
export const PHONE_REALM = "api_cookie";
const STORAGE_KEY = "3asb.authRealm";

export type AuthRealm = typeof PHONE_REALM;

// Used only when localStorage cannot be written (disabled, private mode, full),
// so that the header is still sent for as long as this page lives.
let fallback: AuthRealm | null = null;

function read(): AuthRealm | null {
  try {
    if (window.localStorage.getItem(STORAGE_KEY) === PHONE_REALM) return PHONE_REALM;
  } catch {
    // Unreadable storage: the in-memory value below decides.
  }
  return fallback;
}

function write(value: AuthRealm | null): void {
  fallback = null;
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, value);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage refused the write: keep the value for this page.
    fallback = value;
  }
}

export const authRealm = {
  current: read,
  enterPhone(): void {
    write(PHONE_REALM);
  },
  leave(): void {
    write(null);
  },
};

/** openapi-fetch middleware: names the realm on every request while it is set. */
export const authRealmMiddleware = {
  onRequest({ request }: { request: Request }): Request {
    if (authRealm.current() === PHONE_REALM) request.headers.set(AUTH_REALM_HEADER, PHONE_REALM);
    return request;
  },
};
