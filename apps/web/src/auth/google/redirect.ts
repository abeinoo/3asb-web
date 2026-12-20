/**
 * "Continue with Google" by redirect (OpenID Connect, response_type=id_token), so one
 * press on the 3asb button opens Google's account chooser (FD-38).
 *
 * Google Identity Services cannot do that for an ID token: its nonce is fixed when the
 * button is initialized, and only a press on Google's own button opens the chooser,
 * which made sign-in two presses. Here the press fetches a fresh Work Pulse nonce and
 * sends the page to Google with it; Google sends the browser back to /sign-in with
 * the ID token in the fragment, and the sign-in screen posts it to the same
 * POST /auth/google/session as before. Work Pulse checks the token and the nonce as it
 * always has.
 *
 * What crosses the round trip, in sessionStorage (this tab only), for at most the
 * nonce's life: a random `state` (to refuse a return this tab did not start), the
 * nonce (Work Pulse needs it back with the token) and the in-app redirect. Never the ID
 * token: it is read from the fragment, the fragment is removed from the address at
 * once, and the token is held in memory only until it is posted. Nothing is logged.
 *
 * Google Cloud: `${origin}/sign-in` must be an authorized redirect URI of the client.
 */
import { safeRedirect } from "../../session/redirect";

export const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const STORE_KEY = "3asb.google-sign-in";

interface Pending {
  state: string;
  nonce: string;
  redirect?: string;
  /** ms since the epoch: the nonce's expiry on the server. */
  expiresAt: number;
}

/** Where Google sends the browser back: the sign-in page of this origin, with no query. */
export function googleRedirectUri(): string {
  return `${window.location.origin}/sign-in`;
}

function randomState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

let navigateTo: (url: string) => void = (url) => window.location.assign(url);
/** Test seam: replaces the page navigation to Google. */
export function setGoogleNavigation(navigate: ((url: string) => void) | null): void {
  navigateTo = navigate ?? ((url) => window.location.assign(url));
}

export interface BeginGoogleSignIn {
  clientId: string;
  nonce: string;
  expiresAt: Date;
  redirect: string | undefined;
  locale: string;
}

/** Saves the round trip's state, then leaves for Google's account chooser. Throws if storage is unavailable. */
export function beginGoogleRedirect({ clientId, nonce, expiresAt, redirect, locale }: BeginGoogleSignIn): void {
  const state = randomState();
  const pending: Pending = { state, nonce, expiresAt: expiresAt.getTime() };
  const back = safeRedirect(redirect);
  if (back) pending.redirect = back;
  window.sessionStorage.setItem(STORE_KEY, JSON.stringify(pending));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleRedirectUri(),
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    state,
    prompt: "select_account",
    hl: locale,
  });
  navigateTo(`${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`);
}

export type GoogleReturn =
  | { kind: "none" }
  /** Google returned a token for the state this tab saved. */
  | { kind: "credential"; idToken: string; nonce: string; redirect: string | undefined }
  /** The person closed or declined Google's chooser. */
  | { kind: "cancelled"; redirect: string | undefined }
  /** The nonce ran out while the person was at Google. */
  | { kind: "expired"; redirect: string | undefined }
  /** No saved state, a state that does not match, or a Google error: nothing is sent. */
  | { kind: "refused"; redirect: string | undefined };

function readPending(): Pending | null {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY);
    window.sessionStorage.removeItem(STORE_KEY); // single use, whatever happens next
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Pending>;
    if (typeof value.state !== "string" || typeof value.nonce !== "string" || typeof value.expiresAt !== "number") return null;
    const pending: Pending = { state: value.state, nonce: value.nonce, expiresAt: value.expiresAt };
    const back = safeRedirect(value.redirect);
    if (back) pending.redirect = back;
    return pending;
  } catch {
    return null;
  }
}

/** True when the address fragment is Google's answer (it always carries `state`). */
export function isGoogleReturn(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.has("state") && (params.has("id_token") || params.has("error"));
}

/**
 * Reads Google's answer from the fragment and the saved state, once: the saved state
 * is removed, so the same answer can never be used twice. The caller removes the
 * fragment from the address.
 */
export function readGoogleReturn(hash: string, now = Date.now()): GoogleReturn {
  if (!isGoogleReturn(hash)) return { kind: "none" };
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const pending = readPending();
  const redirect = pending?.redirect;
  if (!pending || params.get("state") !== pending.state) return { kind: "refused", redirect };
  const error = params.get("error");
  if (error) return error === "access_denied" ? { kind: "cancelled", redirect } : { kind: "refused", redirect };
  if (now >= pending.expiresAt) return { kind: "expired", redirect };
  const idToken = params.get("id_token");
  if (!idToken) return { kind: "refused", redirect };
  return { kind: "credential", idToken, nonce: pending.nonce, redirect };
}

/** Test seam: forgets any round trip in progress. */
export function clearGoogleRedirectState(): void {
  try {
    window.sessionStorage.removeItem(STORE_KEY);
  } catch {
    // storage unavailable: nothing to clear
  }
}
