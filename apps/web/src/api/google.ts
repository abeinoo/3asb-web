/**
 * Google Sign-In into the existing cookie session, exactly as Work Pulse
 * documents it (docs/api/google-sign-in-integration.md §2.1, §2.2a). Google
 * proves who the person is; Work Pulse decides whether they may sign in (only an
 * account already linked to that Google `sub`, never by email, never a new
 * account) and issues its own session. Nothing here checks eligibility.
 *
 * Browser only: the session endpoint, never /auth/google/tokens (native apps).
 */
import type { MeContext } from "@3asb/api";
import { ApiError, unwrap, type ApiSuccess } from "@3asb/core";
import { api, call, csrf } from "./client";
import { afterOtherSignIn } from "./session";

/** A sign-in nonce. Single-use; held in memory only, for one Google prompt. */
export interface GoogleNonce {
  nonce: string;
  expiresAt: Date;
}

/**
 * The nonce lives 10 minutes on the server (Nonces::TTL). Used when expires_at is
 * missing or unreadable, so a nonce is never kept longer than the server keeps it.
 */
const NONCE_TTL_MS = 10 * 60_000;

/**
 * Contract gap CG-001: createGoogleSignInNonce types its `data` as an open object
 * and names { nonce, purpose, expires_at } only in prose. Only those fields are
 * read, and the nonce is required; without it the response is a broken contract.
 */
function readNonce(success: ApiSuccess<unknown>): GoogleNonce {
  const data = typeof success.data === "object" && success.data !== null ? (success.data as Record<string, unknown>) : null;
  const nonce = data?.["nonce"];
  if (typeof nonce !== "string" || nonce === "") {
    throw new ApiError({ status: success.status, code: "internal_error", message: "", requestId: success.requestId, contract: "unparsed" });
  }
  const parsed = typeof data?.["expires_at"] === "string" ? new Date(data["expires_at"]) : null;
  const fallback = new Date(Date.now() + NONCE_TTL_MS);
  const expiresAt = parsed && !Number.isNaN(parsed.getTime()) && parsed < fallback ? parsed : fallback;
  return { nonce, expiresAt };
}

/**
 * POST /api/v1/auth/google/nonce (createGoogleSignInNonce), purpose sign_in.
 * A browser cookie write, so it carries the CSRF token. Called only when the user
 * asks to continue with Google: the endpoint is rate limited per IP, and a
 * workplace often shares one IP. 404 means Google Sign-In is off on this server.
 */
export async function requestGoogleNonce(): Promise<GoogleNonce> {
  return requestNonce("sign_in");
}

async function requestNonce(purpose: "sign_in"): Promise<GoogleNonce> {
  await csrf.ensureForSignIn();
  return readNonce(unwrap(await call(() => api().POST("/api/v1/auth/google/nonce", { body: { purpose } }))));
}

export interface GoogleCredential {
  idToken: string;
  nonce: string;
}

/**
 * csrf (T0) → POST /auth/google/session with T0 → csrf again (T1) → /me, the same
 * sequence as the password sign-in (session.ts signIn): the session cookie is set
 * and the CSRF token rotates. Throws ApiError or NetworkError, never retried: a
 * nonce works once, so a retry needs a new Google prompt.
 */
export async function signInWithGoogle({ idToken, nonce }: GoogleCredential): Promise<MeContext> {
  await csrf.refreshForSignIn();
  unwrap(await call(() => api().POST("/api/v1/auth/google/session", { body: { id_token: idToken, nonce } })));
  return afterOtherSignIn();
}
