/**
 * First-time activation and invite-link registration, exactly as the contract
 * describes them. Work Pulse decides who may activate or join; nothing here
 * checks that.
 *
 * Contract gap CG-001: these operations type their `data` as an open object and
 * name its fields only in prose (the OtpChallenge description, and "returns a
 * single-use 10-minute activation_token"). Only those prose-named fields are
 * read, and each is checked at runtime. A response without them is a broken
 * contract and fails as `internal_error`, never as a guess.
 *
 * Every write here needs the CSRF token (FD-03): it is fetched before the first
 * call and re-read after activation signs the user in, because sign-in rotates it.
 */
import type { components, MeContext } from "@3asb/api";
import { ApiError, unwrap, type ApiSuccess } from "@3asb/core";
import { api, call, csrf } from "./client";
import { afterOtherSignIn } from "./session";

export type OtpChannel = components["schemas"]["OtpChallengeData"]["channel"];
/** Progress of the current code (OtpChallengeData.delivery_state). */
export type DeliveryState = components["schemas"]["OtpChallengeData"]["delivery_state"];

const CHANNELS: readonly string[] = ["sms", "whatsapp", "email"] satisfies OtpChannel[];
const DELIVERY_STATES: readonly string[] = ["queued", "submitted", "delivered", "failed"] satisfies DeliveryState[];

/** The prose-documented OtpChallenge fields this UI uses (CG-001). */
export interface OtpChallenge {
  challengeToken: string;
  /** Masked destination, such as "+20 ••• ••78". Null when the response leaves it out. */
  destinationHint: string | null;
  /** When the next resend is allowed. Null when absent or unreadable. */
  resendAvailableAt: Date | null;
  /**
   * When the current code stops working: authoritative, and it MAY CHANGE (a WhatsApp
   * failure replaces the code). Null while no code is usable yet, or when unreadable.
   * Never extended or recomputed here: always the latest answer's value.
   */
  expiresAt: Date | null;
  /** Resends left (0–3). Null when absent or unreadable. */
  resendsRemaining: number | null;
  /** delivery_state "failed": no channel could deliver this code, so none is valid. */
  deliveryFailed: boolean;
  /** The channel asked for. Null when absent or unknown. */
  channel: OtpChannel | null;
  /** Progress of the current code. Null when absent or unknown. Activation always answers "queued". */
  deliveryState: DeliveryState | null;
  /** The channel actually used: SMS after a WhatsApp fallback. Null when absent or unknown. */
  deliveryChannel: OtpChannel | null;
}

function broken(success: ApiSuccess<unknown>): ApiError {
  return new ApiError({
    status: success.status,
    code: "internal_error",
    message: "",
    requestId: success.requestId,
    contract: "unparsed",
  });
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function optionalDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function oneOf<T extends string>(value: unknown, allowed: readonly string[]): T | null {
  return typeof value === "string" && allowed.includes(value) ? (value as T) : null;
}

function optionalCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Reads an OtpChallenge body; only challenge_token is required to continue. */
export function readChallenge(success: ApiSuccess<unknown>): OtpChallenge {
  const data = record(success.data);
  const challengeToken = optionalString(data?.["challenge_token"]);
  if (!data || !challengeToken) throw broken(success);
  return {
    challengeToken,
    destinationHint: optionalString(data["destination_hint"]),
    resendAvailableAt: optionalDate(data["resend_available_at"]),
    expiresAt: optionalDate(data["expires_at"]),
    resendsRemaining: optionalCount(data["resends_remaining"]),
    deliveryFailed: data["delivery_state"] === "failed",
    channel: oneOf<OtpChannel>(data["channel"], CHANNELS),
    deliveryState: oneOf<DeliveryState>(data["delivery_state"], DELIVERY_STATES),
    deliveryChannel: oneOf<OtpChannel>(data["delivery_channel"], CHANNELS),
  };
}

// --- Activation: an account a business created, waiting for its first password ---

/**
 * POST /auth/activation (startActivation). Always 202 with the same shape whether
 * or not an eligible account exists, so the UI cannot tell and never claims to.
 */
export async function startActivation(identifier: string, channel: OtpChannel): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/activation", { body: { identifier, channel } }))));
}

/** POST /auth/activation/resend (resendActivationCode). */
export async function resendActivationCode(challengeToken: string): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/activation/resend", { body }))));
}

/**
 * POST /auth/activation/status (getActivationChallengeStatus). Read-only. Its answer
 * is the same whether or not an account is waiting and never changes between sends
 * (no delivery progress, an account-independent expiry), so the UI does not poll it.
 * The challenge token travels in the body only, never in a URL.
 */
export async function getActivationStatus(challengeToken: string, signal?: AbortSignal): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/auth/activation/status", { body, signal }))));
}

/** POST /auth/activation/verify (verifyActivationCode): the single-use activation_token. */
export async function verifyActivationCode(challengeToken: string, otpCode: string): Promise<string> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken, otp_code: otpCode };
  const success = unwrap(await call(() => api().POST("/api/v1/auth/activation/verify", { body })));
  const token = optionalString(record(success.data)?.["activation_token"]);
  if (!token) throw broken(success);
  return token;
}

/**
 * POST /auth/activation/complete (completeActivation) sets the password and
 * signs in with a session cookie. The CSRF token rotates with the new session,
 * so it is read again before /me, as after login.
 */
export async function completeActivation(activationToken: string, password: string): Promise<MeContext> {
  await csrf.ensureForSignIn();
  const body = { activation_token: activationToken, password, password_confirmation: password };
  unwrap(await call(() => api().POST("/api/v1/auth/activation/complete", { body })));
  return afterOtherSignIn();
}

// --- Registration: asking to join a business through its invite link ---

/**
 * POST /registration_links/resolve (resolveRegistrationLink). Only the status is
 * used: 200 means the link is live, 404 that it is unknown or revoked. The
 * summary mentions a business display name, but no field is named (CG-001), so
 * it is not read.
 */
export async function resolveRegistrationLink(registrationToken: string): Promise<void> {
  await csrf.ensureForSignIn();
  unwrap(await call(() => api().POST("/api/v1/registration_links/resolve", { body: { registration_token: registrationToken } })));
}

export interface RegistrationDetails {
  registrationToken: string;
  firstName: string;
  lastName: string;
  /** Exactly one of phone and email is sent, matching the channel. */
  contact: { kind: "phone"; value: string } | { kind: "email"; value: string };
  channel: OtpChannel;
}

/** POST /registration_requests (createRegistrationRequest). */
export async function createRegistrationRequest(details: RegistrationDetails): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = {
    registration_token: details.registrationToken,
    first_name: details.firstName,
    last_name: details.lastName,
    channel: details.channel,
    ...(details.contact.kind === "phone" ? { phone_number: details.contact.value } : { email: details.contact.value }),
  };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/registration_requests", { body }))));
}

/** POST /registration_requests/resend (resendRegistrationCode). */
export async function resendRegistrationCode(challengeToken: string): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/registration_requests/resend", { body }))));
}

/**
 * POST /registration_requests/status (getRegistrationChallengeStatus). Read-only: the
 * current delivery progress and the authoritative expires_at (which changes when a
 * WhatsApp failure is replaced by an SMS code). The challenge token is the capability.
 */
export async function getRegistrationStatus(challengeToken: string, signal?: AbortSignal): Promise<OtpChallenge> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken };
  return readChallenge(unwrap(await call(() => api().POST("/api/v1/registration_requests/status", { body, signal }))));
}

/** POST /registration_requests/verify (verifyRegistrationRequest): always 202 when accepted. */
export async function verifyRegistrationRequest(challengeToken: string, otpCode: string): Promise<void> {
  await csrf.ensureForSignIn();
  const body = { challenge_token: challengeToken, otp_code: otpCode };
  unwrap(await call(() => api().POST("/api/v1/registration_requests/verify", { body })));
}
