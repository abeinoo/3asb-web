import { isApiError } from "@3asb/core";
import type { ShellMessageId } from "@3asb/i18n";
import { useDescribeError } from "../components/States";
import { useT } from "../i18n/useT";

/**
 * One-time-code failures carry `details[].code = "otp.<reason>"` (OtpResponses).
 * The contract names six reasons; the others are the reasons Work Pulse sends
 * today without documenting them (CG-010). An unknown reason falls back to the
 * error code's own message, never to a guess.
 */
const OTP_MESSAGES: Readonly<Record<string, ShellMessageId>> = {
  // Documented in the contract.
  "otp.invalid_destination": "auth.otp.invalidDestination",
  "otp.invalid_channel": "auth.otp.invalidChannel",
  "otp.channel_unavailable": "auth.otp.channelUnavailable",
  "otp.captcha_required": "auth.otp.captchaRequired",
  "otp.unavailable": "auth.otp.unavailable",
  // Sent by Work Pulse, not documented (CG-010).
  "otp.invalid": "auth.otp.invalid",
  "otp.expired": "auth.otp.expired",
  "otp.locked": "auth.otp.locked",
  "otp.not_found": "auth.otp.notFound",
  "otp.resend_limit": "auth.otp.resendLimit",
  "otp.grant_invalid": "auth.otp.grantInvalid",
};

/** After these, the challenge is spent: the only way on is to start again. */
const RESTART_REASONS: ReadonlySet<string> = new Set(["otp.locked", "otp.not_found", "otp.resend_limit", "otp.grant_invalid"]);

export interface AuthFailure {
  message: string;
  requestId: string | null;
  /** The current challenge cannot continue. */
  restart: boolean;
}

export function otpReason(error: unknown): string | null {
  if (!isApiError(error)) return null;
  return error.details.find((detail) => detail.code?.startsWith("otp."))?.code ?? null;
}

/** Words for a failed onboarding call: the OTP reason, a wait time, or the code's message. */
export function useDescribeAuthError(): (error: unknown) => AuthFailure {
  const t = useT();
  const describe = useDescribeError();
  return (error) => {
    const reason = otpReason(error);
    const requestId = isApiError(error) ? error.requestId : null;
    const restart = reason !== null && RESTART_REASONS.has(reason);
    const known = reason ? OTP_MESSAGES[reason] : undefined;
    if (isApiError(error) && error.code === "rate_limited" && error.retryAfterSeconds && reason !== "otp.captcha_required") {
      return { message: t("auth.tooMany", { seconds: error.retryAfterSeconds }), requestId, restart };
    }
    if (known) return { message: t(known), requestId, restart };
    const described = describe(error);
    return { message: described.message, requestId: described.requestId, restart };
  };
}
