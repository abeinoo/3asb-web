/**
 * Polling a one-time-code challenge's status while its code is on the way
 * (Work Pulse docs/architecture/otp_channel_fallback.md, "Client integration").
 *
 * - One request at a time: the next one is scheduled only after the previous
 *   answer (or failure) arrives, so requests never overlap.
 * - Every POLL_INTERVAL_MS while delivery_state is queued or submitted, for at most
 *   POLL_WINDOW_MS; it stops at delivered or failed.
 * - otp.not_found, otp.locked and otp.expired end the challenge: it stops and
 *   reports, and never starts a new challenge by itself.
 * - Other failures (offline, 429, 5xx) are retried at the same pace inside the same
 *   window, and after MAX_CONSECUTIVE_FAILURES in a row it stops and reports.
 * - stop() cancels the timer and aborts the request in flight; nothing is reported
 *   after it.
 *
 * Framework-free, so the timing can be tested with fake timers alone.
 */
import type { OtpChallenge } from "../api/onboarding";
import { otpReason } from "./authErrors";

export const POLL_INTERVAL_MS = 5_000;
export const POLL_WINDOW_MS = 120_000;
export const MAX_CONSECUTIVE_FAILURES = 3;

/** Status errors after which the challenge cannot go on. */
export const TERMINAL_STATUS_REASONS: ReadonlySet<string> = new Set(["otp.not_found", "otp.locked", "otp.expired"]);

export type StatusFetcher = (challengeToken: string, signal: AbortSignal) => Promise<OtpChallenge>;

export function isDeliveryPending(challenge: OtpChallenge): boolean {
  return challenge.deliveryState === "queued" || challenge.deliveryState === "submitted";
}

export interface PollingHandlers {
  /** A newer authoritative answer: replace the displayed challenge with it. */
  onUpdate: (challenge: OtpChallenge) => void;
  /** The challenge has ended (otp.not_found / otp.locked / otp.expired). */
  onTerminal: (error: unknown) => void;
  /** Status could not be read MAX_CONSECUTIVE_FAILURES times in a row. */
  onUnreachable: () => void;
}

/**
 * Starts polling `challengeToken` and returns stop(). Call it only while the
 * challenge's delivery is pending; it waits one interval before the first read.
 */
export function startChallengePolling(challengeToken: string, fetchStatus: StatusFetcher, handlers: PollingHandlers): () => void {
  const deadline = Date.now() + POLL_WINDOW_MS;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let failures = 0;

  const stop = () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    controller?.abort();
    controller = undefined;
  };

  const schedule = () => {
    const delay = Math.min(POLL_INTERVAL_MS, deadline - Date.now());
    if (delay <= 0) return stop();
    timer = setTimeout(() => void tick(), delay);
  };

  const tick = async () => {
    timer = undefined;
    if (stopped) return;
    controller = new AbortController();
    const { signal } = controller;
    try {
      const next = await fetchStatus(challengeToken, signal);
      if (stopped || signal.aborted) return;
      failures = 0;
      handlers.onUpdate(next);
      if (isDeliveryPending(next)) schedule();
      else stop();
    } catch (error) {
      if (stopped || signal.aborted) return;
      const reason = otpReason(error);
      if (reason !== null && TERMINAL_STATUS_REASONS.has(reason)) {
        stop();
        handlers.onTerminal(error);
        return;
      }
      failures += 1;
      if (failures >= MAX_CONSECUTIVE_FAILURES) {
        stop();
        handlers.onUnreachable();
        return;
      }
      schedule();
    }
  };

  schedule();
  return stop;
}
