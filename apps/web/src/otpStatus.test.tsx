/**
 * The OTP challenge status reads (Work Pulse PR #292): the four API operations, and
 * the code step that polls them. Timers are fake (advancing with real time, so the
 * Testing Library waits still work); the backend is the MSW fake.
 */
import { isApiError } from "@3asb/core";
import { shellCatalogs } from "@3asb/i18n";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { csrf } from "./api/client";
import { getContactChangeStatus, getContactVerificationStatus } from "./api/contactOtp";
import { getActivationStatus, getRegistrationStatus } from "./api/onboarding";
import { POLL_INTERVAL_MS, POLL_WINDOW_MS } from "./auth/challengePolling";
import { backend, otpFailure, server } from "./test/backend";
import { otpChallenge, TEST_INVITE_TOKEN } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

const STATUS_ROUTES = {
  activation: "/api/v1/auth/activation/status",
  registration: "/api/v1/registration_requests/status",
  contactVerification: "/api/v1/me/contact_verifications/status",
  contactChange: "/api/v1/me/contact_changes/status",
} as const;

/** Every URL requested, to prove no challenge token ever travels in one. */
let requestedUrls: string[] = [];
const record = ({ request }: { request: Request }) => void requestedUrls.push(request.url);

beforeEach(() => {
  requestedUrls = [];
  server.events.on("request:start", record);
});
afterEach(() => {
  server.events.removeListener("request:start", record);
});

const statusCalls = (route: string) => backend.bodies.filter((entry) => entry.route === `POST ${route}`);
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

describe("the four status operations", () => {
  const cases = [
    { name: "activation", call: getActivationStatus, route: STATUS_ROUTES.activation, session: false },
    { name: "registration", call: getRegistrationStatus, route: STATUS_ROUTES.registration, session: false },
    { name: "contact verification", call: getContactVerificationStatus, route: STATUS_ROUTES.contactVerification, session: true },
    { name: "contact change", call: getContactChangeStatus, route: STATUS_ROUTES.contactChange, session: true },
  ];

  it.each(cases)("$name: POSTs only the token in the body, with the CSRF token, and reads the challenge", async ({ call, route, session }) => {
    csrf.clear();
    backend.signedIn = session;
    const result = await call("secret-challenge-token");

    expect(statusCalls(route).map((entry) => entry.body)).toEqual([{ challenge_token: "secret-challenge-token" }]);
    expect(backend.writeTokens.at(-1)).toBe(backend.csrfToken);
    expect(result.challengeToken).toBe("secret-challenge-token");
    expect(result.expiresAt).toBeInstanceOf(Date);
    expect(requestedUrls.some((url) => url.includes("secret-challenge-token"))).toBe(false);
  });

  it.each(cases.filter((entry) => entry.session))("$name: needs the signed-in session (401 without one)", async ({ call }) => {
    csrf.clear();
    backend.signedIn = false;
    const error = await call("token").catch((caught: unknown) => caught);
    expect(isApiError(error) && error.status).toBe(401);
  });

  it("reads delivery progress, the fallback channel and a null expiry", async () => {
    server.use(
      http.post(`*${STATUS_ROUTES.registration}`, () =>
        HttpResponse.json(otpChallenge("t", { channel: "whatsapp", delivery_state: "queued", delivery_channel: "sms", expires_at: null })),
      ),
    );
    csrf.clear();
    const result = await getRegistrationStatus("t");
    expect(result).toMatchObject({ channel: "whatsapp", deliveryState: "queued", deliveryChannel: "sms", expiresAt: null, deliveryFailed: false });
  });

  it("passes the abort signal through, so a poll can be cancelled", async () => {
    csrf.clear();
    await csrf.ensure();
    const controller = new AbortController();
    controller.abort();
    await expect(getRegistrationStatus("t", controller.signal)).rejects.toThrow();
    expect(statusCalls(STATUS_ROUTES.registration)).toEqual([]);
  });
});

/** Answers each registration status read with the next body; the last one repeats. */
function registrationStatusSequence(...answers: (() => Response)[]) {
  let index = 0;
  server.use(
    http.post(`*${STATUS_ROUTES.registration}`, async ({ request }) => {
      backend.bodies.push({ route: `POST ${STATUS_ROUTES.registration}`, body: await request.json() });
      const answer = answers[Math.min(index, answers.length - 1)]!;
      index += 1;
      return answer();
    }),
  );
}

function statusBody(token: string, overrides: Record<string, unknown>) {
  return () => HttpResponse.json(otpChallenge(token, { channel: "whatsapp", ...overrides }));
}

function registrationStartsWith(overrides: Record<string, unknown>) {
  server.use(
    http.post("*/api/v1/registration_requests", () =>
      HttpResponse.json(otpChallenge("reg-challenge", { channel: "whatsapp", ...overrides }) as JsonBodyType, { status: 202 }),
    ),
  );
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

type Labels = (typeof shellCatalogs)["en"]["messages"];

/** Search → "I have an invite link" → link → details → code step, in the given language. */
async function reachRegistrationCode(locale: "en" | "ar" = "en") {
  const m: Labels = shellCatalogs[locale].messages;
  const rendered = renderApp({ path: "/join", locale });
  // /join opens the business search; the invite link is one step away.
  await screen.findByRole("heading", { level: 1, name: m["joinRequest.searchTitle"] });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(screen.getByRole("button", { name: m["joinRequest.haveInvite"] }));
  await screen.findByRole("heading", { level: 1, name: m["join.title"] });
  await user.type(screen.getByRole("textbox", { name: new RegExp("^" + m["join.link"]) }), TEST_INVITE_TOKEN);
  await user.click(screen.getByRole("button", { name: m["signIn.continue"] }));
  await screen.findByRole("heading", { level: 1, name: m["join.detailsTitle"] });
  await user.type(screen.getByRole("textbox", { name: new RegExp("^" + m["join.firstName"]) }), "Salma");
  await user.type(screen.getByRole("textbox", { name: new RegExp("^" + m["join.lastName"]) }), "Synthetic");
  await user.type(screen.getByRole("textbox", { name: new RegExp("^" + m["auth.phone"]) }), "0101 234 5678");
  await user.click(screen.getByRole("radio", { name: m["auth.channelWhatsapp"] }));
  await user.click(screen.getByRole("button", { name: m["auth.sendCode"] }));
  await screen.findByRole("heading", { level: 1, name: m["join.codeTitle"] });
  return { ...rendered, user };
}

const expiryText = () => screen.queryByText(/The code expires in/)?.textContent ?? null;
/** The countdown's m:ss, with the bidi isolates removed. */
const countdown = () => expiryText()?.match(/(\d+):(\d\d)/)?.slice(1).map(Number) ?? null;
/** The countdown in seconds. */
const remaining = () => {
  const parts = countdown();
  return parts ? parts[0]! * 60 + parts[1]! : null;
};

describe("registration code step: polling and the authoritative expiry", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("follows a WhatsApp → SMS fallback: waits with no countdown, then shows the new, shorter expiry, then stops", async () => {
    registrationStartsWith({ delivery_state: "submitted", delivery_channel: "whatsapp", expires_at: minutesFromNow(10) });
    registrationStatusSequence(
      // WhatsApp failed late: the old code is dead, the SMS code does not exist yet.
      statusBody("reg-challenge", { delivery_state: "queued", delivery_channel: "sms", expires_at: null }),
      // The replacement SMS code, valid 5 minutes from its generation.
      statusBody("reg-challenge", { delivery_state: "submitted", delivery_channel: "sms", expires_at: minutesFromNow(5) }),
      statusBody("reg-challenge", { delivery_state: "delivered", delivery_channel: "sms", expires_at: minutesFromNow(5) }),
    );
    await reachRegistrationCode();

    expect(screen.getByText(/Sending your code by WhatsApp\./)).toBeTruthy();
    expect(remaining()).toBeGreaterThan(590); // the WhatsApp code's 10 minutes, as the server said
    expect(remaining()).toBeLessThanOrEqual(600);

    await advance(POLL_INTERVAL_MS);
    await screen.findByText("Your code is on its way.");
    expect(expiryText()).toBeNull(); // no countdown while no code is usable
    expect(screen.getByText("WhatsApp couldn't deliver the code, so we're sending it by text message instead.")).toBeTruthy();

    await advance(POLL_INTERVAL_MS);
    await screen.findByText(/The code expires in/);
    expect(remaining()).toBeLessThanOrEqual(300); // replaced by the authoritative, SHORTER expiry: never kept at 10 or extended
    expect(remaining()).toBeGreaterThan(240); // the SMS code's own window (its answer was built before the flow ran)
    expect(screen.getByText(/Sending your code by text message\./)).toBeTruthy();

    await advance(POLL_INTERVAL_MS);
    await vi.waitFor(() => expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(3));
    expect(screen.queryByText(/Sending your code by/)).toBeNull(); // delivered
    await advance(POLL_WINDOW_MS);
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(3); // stopped at delivered
    expect(statusCalls(STATUS_ROUTES.registration).every((entry) => JSON.stringify(entry.body) === '{"challenge_token":"reg-challenge"}')).toBe(true);
  });

  it("counts down from the server's expiry, then says the code expired and offers a resend", async () => {
    registrationStartsWith({ delivery_state: "delivered", delivery_channel: "whatsapp", expires_at: new Date(Date.now() + 3_000).toISOString() });
    await reachRegistrationCode();
    expect(expiryText()).not.toBeNull();

    await advance(4_000);
    await screen.findByText("This code has expired. Ask for a new one.");
    expect(expiryText()).toBeNull();
    expect(screen.getByRole("button", { name: "Send a new code" })).toBeTruthy();
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(0); // nothing pending: no polling
  });

  it.each([
    ["not_found", "This verification has ended. Start again."],
    ["expired", "This verification has ended. Start again."],
    ["locked", "Too many wrong codes. Start again to get a new one."],
  ])("stops polling at otp.%s, ends the challenge and never starts a new one by itself", async (reason, message) => {
    registrationStartsWith({ delivery_state: "queued", delivery_channel: "whatsapp" });
    registrationStatusSequence(() => otpFailure(reason));
    await reachRegistrationCode();

    await advance(POLL_INTERVAL_MS);
    await screen.findByText(message);
    expect(screen.getByRole("button", { name: "Verify" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
    await advance(POLL_WINDOW_MS);
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(1);
    // No new challenge behind the user's back: one start, no resend.
    expect(requestedUrls.filter((url) => url.endsWith("/api/v1/registration_requests"))).toHaveLength(1);
    expect(requestedUrls.filter((url) => url.endsWith("/api/v1/registration_requests/resend"))).toHaveLength(0);
  });

  it("stops polling once a code is submitted", async () => {
    registrationStartsWith({ delivery_state: "submitted", delivery_channel: "whatsapp" });
    const { user } = await reachRegistrationCode();

    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), "000000");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByText("That code isn't right. Check it and try again.");
    await advance(POLL_WINDOW_MS);
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(0);
  });

  it("stops when the step goes away (Start again)", async () => {
    registrationStartsWith({ delivery_state: "submitted", delivery_channel: "whatsapp" });
    registrationStatusSequence(statusBody("reg-challenge", { delivery_state: "submitted", delivery_channel: "whatsapp" }));
    const { user } = await reachRegistrationCode();
    await advance(POLL_INTERVAL_MS);
    await vi.waitFor(() => expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(1));

    await user.click(screen.getAllByRole("button", { name: "Start again" }).at(-1)!);
    await screen.findByRole("heading", { level: 1, name: "Join a business" });
    await advance(POLL_WINDOW_MS);
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(1);
  });

  it("says when status can't be read, retries at most three times in a row, then stops", async () => {
    registrationStartsWith({ delivery_state: "submitted", delivery_channel: "whatsapp" });
    registrationStatusSequence(() => HttpResponse.error());
    await reachRegistrationCode();

    await advance(POLL_INTERVAL_MS * 3);
    await screen.findByText("We can't check on your code right now. If it arrives, you can still enter it.");
    await advance(POLL_WINDOW_MS);
    expect(statusCalls(STATUS_ROUTES.registration)).toHaveLength(3); // three failed reads, then no more
    expect(requestedUrls.filter((url) => url.endsWith(STATUS_ROUTES.registration))).toHaveLength(3);
  });

  it("shows the resend cooldown, then polls the resent challenge with its new token", async () => {
    registrationStartsWith({
      delivery_state: "delivered",
      delivery_channel: "whatsapp",
      resend_available_at: new Date(Date.now() + 60_000).toISOString(),
    });
    server.use(
      http.post("*/api/v1/registration_requests/resend", () =>
        HttpResponse.json(otpChallenge("reg-challenge-2", { channel: "whatsapp", delivery_state: "queued", delivery_channel: "whatsapp", expires_at: null }), {
          status: 202,
        }),
      ),
    );
    registrationStatusSequence(statusBody("reg-challenge-2", { delivery_state: "delivered", delivery_channel: "whatsapp", expires_at: minutesFromNow(10) }));
    const { user } = await reachRegistrationCode();

    expect(screen.getByText(/You can ask for a new code in (59|60) seconds\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
    await advance(61_000);
    await user.click(await screen.findByRole("button", { name: "Send a new code" }));
    await screen.findByText("Your code is on its way."); // the resend answer is the new state: no code yet

    await advance(POLL_INTERVAL_MS);
    await screen.findByText(/The code expires in/);
    expect(statusCalls(STATUS_ROUTES.registration).map((entry) => entry.body)).toEqual([{ challenge_token: "reg-challenge-2" }]);
  });

  it("shows the waiting state in Arabic, right to left", async () => {
    const ar = shellCatalogs.ar.messages;
    registrationStartsWith({ delivery_state: "queued", delivery_channel: "whatsapp", expires_at: null });
    await reachRegistrationCode("ar");

    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    expect(screen.getByText(ar["auth.delivery.waiting"])).toBeTruthy();
    expect(screen.queryByText(new RegExp(ar["auth.expiresIn"].split("{")[0]!.trim()))).toBeNull();
  });
});

describe("activation code step", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("never polls: its status discloses no progress and never changes between sends", async () => {
    server.use(
      http.post("*/api/v1/auth/activation", () =>
        HttpResponse.json(otpChallenge("act-challenge", { channel: "whatsapp", delivery_state: "queued", delivery_channel: "whatsapp", expires_at: minutesFromNow(5) }), {
          status: 202,
        }),
      ),
    );
    renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("radio", { name: "WhatsApp" }));
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { level: 1, name: "Check your messages" });

    expect(remaining()).toBeLessThanOrEqual(300); // the server's (account-independent) expiry is still shown
    expect(remaining()).toBeGreaterThan(290);
    expect(screen.queryByText(/Sending your code by/)).toBeNull(); // no progress claims
    await advance(POLL_WINDOW_MS);
    expect(backend.log).not.toContain(`POST ${STATUS_ROUTES.activation}`);
  });
});
