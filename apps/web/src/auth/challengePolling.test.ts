import { ApiError } from "@3asb/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkError } from "../api/client";
import type { DeliveryState, OtpChallenge } from "../api/onboarding";
import {
  MAX_CONSECUTIVE_FAILURES,
  POLL_INTERVAL_MS,
  POLL_WINDOW_MS,
  startChallengePolling,
  type PollingHandlers,
  type StatusFetcher,
} from "./challengePolling";

function challenge(deliveryState: DeliveryState | null, overrides: Partial<OtpChallenge> = {}): OtpChallenge {
  return {
    challengeToken: "token-1",
    destinationHint: null,
    resendAvailableAt: null,
    expiresAt: new Date(Date.now() + 600_000),
    resendsRemaining: 3,
    deliveryFailed: deliveryState === "failed",
    channel: "whatsapp",
    deliveryState,
    deliveryChannel: "whatsapp",
    ...overrides,
  };
}

function otpError(reason: string): ApiError {
  return new ApiError({ status: 422, code: "business_rule_violation", message: "", details: [{ code: `otp.${reason}` }], contract: "standard" });
}

function spyHandlers() {
  return { onUpdate: vi.fn(), onTerminal: vi.fn(), onUnreachable: vi.fn() } satisfies PollingHandlers;
}

describe("challenge status polling", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("polls every 5 seconds (within the 5–10 s contract) while delivery is pending, passing only the token", async () => {
    const fetchStatus = vi.fn<StatusFetcher>().mockResolvedValue(challenge("submitted"));
    const handlers = spyHandlers();
    startChallengePolling("token-1", fetchStatus, handlers);

    expect(POLL_INTERVAL_MS).toBeGreaterThanOrEqual(5_000);
    expect(POLL_INTERVAL_MS).toBeLessThanOrEqual(10_000);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS - 1);
    expect(fetchStatus).not.toHaveBeenCalled(); // waits one interval first
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchStatus).toHaveBeenCalledTimes(1);
    expect(fetchStatus.mock.calls[0]?.[0]).toBe("token-1");
    expect(fetchStatus.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2);
    expect(fetchStatus).toHaveBeenCalledTimes(3);
    expect(handlers.onUpdate).toHaveBeenCalledTimes(3);
  });

  it.each(["delivered", "failed"] as const)("stops once delivery is %s", async (state) => {
    const fetchStatus = vi.fn<StatusFetcher>().mockResolvedValueOnce(challenge("queued")).mockResolvedValueOnce(challenge(state));
    const handlers = spyHandlers();
    startChallengePolling("token-1", fetchStatus, handlers);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 10);
    expect(fetchStatus).toHaveBeenCalledTimes(2);
    expect(handlers.onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ deliveryState: state }));
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops after at most 2 minutes even while delivery is still pending", async () => {
    const fetchStatus = vi.fn<StatusFetcher>().mockResolvedValue(challenge("queued"));
    startChallengePolling("token-1", fetchStatus, spyHandlers());

    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS + POLL_INTERVAL_MS * 10);
    expect(POLL_WINDOW_MS).toBe(120_000);
    expect(fetchStatus).toHaveBeenCalledTimes(POLL_WINDOW_MS / POLL_INTERVAL_MS);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never overlaps requests: the next read waits for a slow answer", async () => {
    let resolve: (value: OtpChallenge) => void = () => {};
    const fetchStatus = vi
      .fn<StatusFetcher>()
      .mockImplementationOnce(() => new Promise<OtpChallenge>((done) => (resolve = done)))
      .mockResolvedValue(challenge("queued"));
    startChallengePolling("token-1", fetchStatus, spyHandlers());

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(fetchStatus).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 4); // the first answer is still out
    expect(fetchStatus).toHaveBeenCalledTimes(1);
    resolve(challenge("queued"));
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(fetchStatus).toHaveBeenCalledTimes(2);
  });

  it("stop() clears the timer, aborts the request in flight and reports nothing after", async () => {
    let signal: AbortSignal | undefined;
    let resolve: (value: OtpChallenge) => void = () => {};
    const fetchStatus = vi.fn<StatusFetcher>((_token, abortSignal) => {
      signal = abortSignal;
      return new Promise<OtpChallenge>((done) => (resolve = done));
    });
    const handlers = spyHandlers();
    const stop = startChallengePolling("token-1", fetchStatus, handlers);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    stop();
    expect(signal?.aborted).toBe(true);
    resolve(challenge("queued"));
    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS);
    expect(handlers.onUpdate).not.toHaveBeenCalled();
    expect(fetchStatus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stop() before the first read means no request at all", async () => {
    const fetchStatus = vi.fn<StatusFetcher>().mockResolvedValue(challenge("queued"));
    startChallengePolling("token-1", fetchStatus, spyHandlers())();
    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS);
    expect(fetchStatus).not.toHaveBeenCalled();
  });

  it.each(["not_found", "locked", "expired"])("stops for good and reports otp.%s as the end of the challenge", async (reason) => {
    const fetchStatus = vi.fn<StatusFetcher>().mockRejectedValue(otpError(reason));
    const handlers = spyHandlers();
    startChallengePolling("token-1", fetchStatus, handlers);

    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS);
    expect(fetchStatus).toHaveBeenCalledTimes(1);
    expect(handlers.onTerminal).toHaveBeenCalledTimes(1);
    expect(handlers.onUnreachable).not.toHaveBeenCalled();
  });

  it("retries network failures at the same pace, and gives up after three in a row", async () => {
    const fetchStatus = vi.fn<StatusFetcher>().mockRejectedValue(new NetworkError(new TypeError("offline")));
    const handlers = spyHandlers();
    startChallengePolling("token-1", fetchStatus, handlers);

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * (MAX_CONSECUTIVE_FAILURES - 1));
    expect(handlers.onUnreachable).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS);
    expect(fetchStatus).toHaveBeenCalledTimes(MAX_CONSECUTIVE_FAILURES);
    expect(handlers.onUnreachable).toHaveBeenCalledTimes(1);
    expect(handlers.onTerminal).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("counts only consecutive failures: an answer in between resets the count", async () => {
    const offline = new NetworkError(new TypeError("offline"));
    const rateLimited = new ApiError({ status: 429, code: "rate_limited", message: "", contract: "standard" });
    const fetchStatus = vi
      .fn<StatusFetcher>()
      .mockRejectedValueOnce(offline)
      .mockRejectedValueOnce(rateLimited)
      .mockResolvedValueOnce(challenge("queued"))
      .mockRejectedValueOnce(offline)
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(challenge("delivered"));
    const handlers = spyHandlers();
    startChallengePolling("token-1", fetchStatus, handlers);

    await vi.advanceTimersByTimeAsync(POLL_WINDOW_MS);
    expect(fetchStatus).toHaveBeenCalledTimes(6);
    expect(handlers.onUnreachable).not.toHaveBeenCalled();
    expect(handlers.onUpdate).toHaveBeenCalledTimes(2);
  });
});
