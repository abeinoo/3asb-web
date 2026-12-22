/**
 * Passwordless sign-in with a one-time code sent to an email address
 * (Work Pulse docs/architecture/authentication_modernization.md §4, §7).
 *
 *   POST /auth/email_otp          startEmailOtpSignIn       email → 202 challenge
 *   POST /auth/email_otp/resend   resendEmailOtpSignInCode  challenge_token → 202 challenge
 *   POST /auth/email_otp/session  loginWithEmailOtpSession  challenge_token + otp_code → cookie session
 *
 * The browser uses the cookie session, never /auth/email_otp/tokens (the mobile
 * token realm). The request step answers the same for every well-formed address,
 * so nothing here can tell, or says, whether an account exists. After a valid
 * code an address without an eligible account is a 422 `auth.<outcome>`
 * (see accountOutcome). 404 means email sign-in is switched off on this server.
 *
 * Every call is a cookie write and carries the CSRF token (FD-03). The session
 * step rotates it, so it is read before the call and again before /me, exactly
 * as signIn() does for /auth/login.
 */
import type { MeContext } from "@3asb/api";
import { unwrap } from "@3asb/core";
import { api, call, csrf } from "./client";
import { readChallenge, type OtpChallenge } from "./onboarding";
import { afterOtherSignIn } from "./session";

/** Sends a code to `email`. Throws ApiError or NetworkError; never retried. */
export async function startEmailSignIn(email: string): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/email_otp", { body: { email } }))));
}

/** A new code for the same challenge; the previous code stops working. */
export async function resendEmailSignInCode(challengeToken: string): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/email_otp/resend", { body }))));
}

/**
 * csrf (T0) → POST /auth/email_otp/session with T0 → csrf again (T1) → /me.
 * The code is single use whatever the answer, so this is never retried.
 */
export async function signInWithEmailCode(challengeToken: string, otpCode: string): Promise<MeContext> {
  await csrf.refreshForSignIn();
  const body = { challenge_token: challengeToken, otp_code: otpCode };
  unwrap(await call(() => api().POST("/api/v1/auth/email_otp/session", { body })));
  return afterOtherSignIn();
}
