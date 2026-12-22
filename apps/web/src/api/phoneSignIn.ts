/**
 * Sign-in with a one-time code sent to a mobile number, code only, no password
 * (FD-44, FD-45; Work Pulse docs/api/authentication.md §1e,
 * docs/architecture/phone_otp_sign_in.md §4 and §8.11).
 *
 *   POST   /auth/phone_otp          startPhoneOtpSignIn        phone (E.164) → 202 challenge
 *   POST   /auth/phone_otp/resend   resendPhoneOtpSignInCode   challenge_token → 202 challenge
 *   POST   /auth/phone_otp/session  loginWithPhoneOtpSession   challenge_token + otp_code → phone API session
 *   DELETE /auth/phone_otp/session  logoutPhoneOtpSession      ends that session only (session.ts signOut)
 *
 * The start answers the same for every number, with or without an account (Work Pulse
 * phone_otp_sign_in.md §2.12, 2026-12-22: the number is proven first), and its
 * delivery fields are masked for this flow: nothing here reads or shows them. 404
 * means phone sign-in is offered nowhere on this server. After a valid code that
 * signs nobody in, the session request fails with the email sign-in account outcome
 * (422 auth.no_account with join / create next steps, …: ../auth/accountOutcome),
 * and the realm is not entered.
 *
 * Work Pulse checks the Origin of these requests, not a Rails CSRF token (D-3): no
 * token is sent and /auth/csrf is never called. The session is an API-only cookie
 * that the HTML pages ignore. Its own CSRF token comes back with it, and every later
 * request names the phone realm (./authRealm): enterPhone() runs only once that
 * session exists, before any other request.
 */
import type { MeContext } from "@3asb/api";
import { unwrap } from "@3asb/core";
import { authRealm } from "./authRealm";
import { api, call, csrf, readCsrfToken } from "./client";
import { readChallenge, type OtpChallenge } from "./onboarding";
import { fetchMe } from "./session";

/** Sends a code to `phone`, a complete E.164 number (CG-011-D4). Never retried: each call may send a message. */
export async function startPhoneSignIn(phone: string): Promise<OtpChallenge> {
  csrf.clear(); // no Rails session token on the phone sign-in requests (D-3)
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/phone_otp", { body: { phone } }))));
}

/** A new code for the same challenge; the previous code stops working. */
export async function resendPhoneSignInCode(challengeToken: string): Promise<OtpChallenge> {
  csrf.clear();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/phone_otp/resend", { body }))));
}

/**
 * POST /auth/phone_otp/session → the phone realm → /me as the phone user.
 * The code is single use whatever the answer, so this is never retried. Nothing
 * changes in the browser unless Work Pulse created the session.
 */
export async function signInWithPhoneCode(challengeToken: string, otpCode: string): Promise<MeContext> {
  csrf.clear();
  const body = { challenge_token: challengeToken, otp_code: otpCode };
  const success = unwrap(await call(() => api().POST("/api/v1/auth/phone_otp/session", { body })));
  const token = readCsrfToken(success);
  authRealm.enterPhone();
  csrf.adoptPhone(token);
  return fetchMe();
}
