/**
 * Status reads for the signed-in contact flows (verifying the user's own contact,
 * changing it). Both run on the cookie session, with the CSRF token, and answer only
 * for the current user's own challenge (another user's answers otp.not_found).
 *
 * The web app has no contact-verification or contact-change screen yet (the
 * capability matrix lists those flows as "Later", behind features.otp). These calls
 * are ready for that screen: it reuses CodeStep, passing the matching status call.
 */
import { unwrap } from "@3asb/core";
import { api, call, csrf } from "./client";
import { readChallenge, type OtpChallenge } from "./onboarding";

/** POST /me/contact_verifications/status (getContactVerificationChallengeStatus). Read-only. */
export async function getContactVerificationStatus(challengeToken: string, signal?: AbortSignal): Promise<OtpChallenge> {
  await csrf.ensure();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/me/contact_verifications/status", { body, signal }))));
}

/** POST /me/contact_changes/status (getContactChangeChallengeStatus). Read-only. */
export async function getContactChangeStatus(challengeToken: string, signal?: AbortSignal): Promise<OtpChallenge> {
  await csrf.ensure();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/me/contact_changes/status", { body, signal }))));
}
