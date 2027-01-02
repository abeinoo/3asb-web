/**
 * Phone one-time-code sign-in and the phone realm lifecycle, against the fake
 * Work Pulse (test/backend.ts), which follows Api::V1::Auth::PhoneOtpsController
 * and Api::PhoneCookieRealm (Work Pulse docs/api/authentication.md §1e,
 * docs/architecture/phone_otp_sign_in.md §8.11). MOCKED ONLY: no message is sent
 * and no real Work Pulse is exercised here (the real-Rails run is e2e/).
 */
import { commonCatalogs } from "@3asb/i18n";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { PHONE_REALM } from "./api/authRealm";
import { csrf } from "./api/client";
import { backend, server } from "./test/backend";
import { standardError, TEST_LOGIN, TEST_OTP_CODE, TEST_PASSWORD, TEST_PHONE_LOGIN } from "./test/fixtures";
import { renderApp } from "./test/renderApp";
import { resetPhoneCodeAvailability } from "./screens/SignInScreen";

const START = "POST /api/v1/auth/phone_otp";
const RESEND = "POST /api/v1/auth/phone_otp/resend";
const SESSION = "POST /api/v1/auth/phone_otp/session";
const SIGN_OUT = "DELETE /api/v1/auth/phone_otp/session";
const REALM_KEY = "3asb.authRealm";
const UNKNOWN_NATIONAL = "011 9999 0000";
const UNKNOWN = "+201199990000";
const KNOWN_NATIONAL = "010 1234 5678"; // TEST_PHONE_LOGIN

const phoneRequests = () => backend.log.filter((entry) => entry.includes("/auth/phone_otp"));
const bodiesOf = (route: string) => backend.bodies.filter((entry) => entry.route === route).map((entry) => entry.body);
const storedRealm = () => window.localStorage.getItem(REALM_KEY);
const codeField = () => screen.getByRole("textbox", { name: /^6-digit code/ }) as HTMLInputElement;

/** The first screen → mobile number → Continue → "Check your phone". */
async function requestCode(national = KNOWN_NATIONAL, path = "/sign-in") {
  backend.phoneOtpEnabled = true;
  const view = renderApp({ path });
  await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), national);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Check your phone" });
  return { ...view, user };
}

/** Signed in by phone: the code pasted into the code step. */
async function signInByPhone(path = "/sign-in") {
  const view = await requestCode(KNOWN_NATIONAL, path);
  codeField().focus();
  await view.user.paste(TEST_OTP_CODE);
  await screen.findByText("Mobile sign-in");
  return view;
}

describe("phone sign-in: requesting a code", () => {
  it("shows the same words for a number with an account and one without, and nothing about delivery", async () => {
    const known = await requestCode(KNOWN_NATIONAL);
    const knownText = document.querySelector("main")?.textContent ?? "";
    known.unmount();
    await requestCode(UNKNOWN_NATIONAL);
    const unknownText = document.querySelector("main")?.textContent ?? "";

    expect(knownText).toContain(`If ⁦${TEST_PHONE_LOGIN}⁩ can receive codes, we've sent a 6-digit code to it.`);
    expect(unknownText.replaceAll(UNKNOWN, TEST_PHONE_LOGIN)).toBe(knownText);
    // The fake answers with delivery_state "queued" and channel whatsapp: neither is shown.
    for (const text of [knownText, unknownText]) {
      expect(text).not.toMatch(/queued|delivered|sent by whatsapp|read|failed/i);
      expect(text).not.toMatch(/no account|not registered|isn't registered/i);
    }
    // Only the number is sent: no channel, no captcha, no password.
    expect(bodiesOf(START)).toEqual([{ phone: TEST_PHONE_LOGIN }, { phone: UNKNOWN }]);
  });

  it("asks nothing of Rails CSRF: no X-CSRF-Token and no /auth/csrf, and no realm header yet", async () => {
    await requestCode();
    expect(backend.log).not.toContain("GET /api/v1/auth/csrf");
    expect(backend.writeTokens).toEqual([null]);
    expect(backend.realmRequests).toEqual([]);
    expect(storedRealm()).toBeNull();
  });

  it("offers no password field on the code step", async () => {
    await requestCode();
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
    expect(codeField().getAttribute("autocomplete")).toBe("one-time-code");
    expect(codeField().getAttribute("inputmode")).toBe("numeric");
    expect(codeField().closest("[dir]")?.getAttribute("dir")).toBe("ltr");
  });

  it("says plainly when codes can't be sent to mobile numbers, and stays on the number step", async () => {
    backend.phoneOtpEnabled = true;
    server.use(
      http.post("*/api/v1/auth/phone_otp", () =>
        HttpResponse.json(standardError("business_rule_violation", "req-ch", [{ code: "otp.channel_unavailable" }]), { status: 422 }),
      ),
    );
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), KNOWN_NATIONAL);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Codes can't be sent to mobile numbers right now. Try again later.")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1, name: "Check your phone" })).toBeNull();
  });

  it("sends one start request however fast Continue is pressed", async () => {
    backend.phoneOtpEnabled = true;
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), KNOWN_NATIONAL);
    const button = screen.getByRole("button", { name: "Continue" });
    await Promise.all([user.click(button), user.click(button), user.click(button)]);
    await screen.findByRole("heading", { level: 1, name: "Check your phone" });
    expect(phoneRequests()).toEqual([START]);
  });
});

describe("phone sign-in: the code step", () => {
  it("signs in with a pasted code: the phone session, then the realm, then the app", async () => {
    const { app, tab } = await signInByPhone("/branches");
    await screen.findByRole("heading", { level: 1, name: "Branches" });

    expect(bodiesOf(SESSION)).toEqual([{ challenge_token: "phone-challenge-1", otp_code: TEST_OTP_CODE }]);
    // The realm is entered only after the session answered: start and session carry no header.
    expect(backend.realmRequests[0]).toBe("GET /api/v1/me");
    expect(backend.realmRequests).not.toContain(START);
    expect(backend.realmRequests).not.toContain(SESSION);
    expect(storedRealm()).toBe(PHONE_REALM);
    // The phone session's own write token, never the Rails one; never the native token realm.
    expect(csrf.current()).toBe(backend.phoneCsrfToken);
    expect(backend.log).not.toContain("GET /api/v1/auth/csrf");
    expect(backend.log).not.toContain("POST /api/v1/auth/phone_otp/tokens");
    expect(backend.writeTokens).toEqual([null, null]);
    expect(tab.posted).toEqual([{ type: "signed-in" }]);
    expect(app.router.state.location.pathname).toBe("/branches");
    expect(screen.getByText("Mobile sign-in")).toBeTruthy();

    // Nothing of the attempt is kept: not in the address, storage or the query cache.
    expect(app.router.state.location.href).not.toContain(TEST_OTP_CODE);
    expect(app.router.state.location.href).not.toContain("phone-challenge");
    const stored = JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage });
    expect(stored).not.toContain(TEST_OTP_CODE);
    expect(stored).not.toContain("phone-challenge");
    expect(stored).not.toContain(TEST_PHONE_LOGIN);
    const cache = JSON.stringify(app.queryClient.getMutationCache().getAll().map((mutation) => mutation.state));
    expect(cache).not.toContain(TEST_OTP_CODE);
  });

  it("never writes the code to the console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level));
    try {
      await signInByPhone();
      for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(TEST_OTP_CODE);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it("does not enter the realm on a wrong code: the field says so and takes the right one next", async () => {
    const { user } = await requestCode();
    await user.type(codeField(), "111111");
    expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(codeField()));
    expect(codeField().value).toBe("");
    expect(storedRealm()).toBeNull();
    expect(backend.realmRequests).toEqual([]);
    expect(csrf.current()).toBeNull();

    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByText("Mobile sign-in");
    expect(storedRealm()).toBe(PHONE_REALM);
  });

  it("reads a wrong code the same for a number with or without an account: nothing is revealed before a valid code", async () => {
    const texts: string[] = [];
    for (const national of [KNOWN_NATIONAL, UNKNOWN_NATIONAL]) {
      const { user, unmount } = await requestCode(national);
      await user.type(codeField(), "000000");
      await screen.findByText("That code isn't right. Check it and try again.");
      texts.push((document.querySelector("main")?.textContent ?? "").replaceAll(UNKNOWN, TEST_PHONE_LOGIN));
      expect(storedRealm()).toBeNull();
      unmount();
    }
    expect(texts[1]).toBe(texts[0]);
  });

  it("checks the code's length before sending it", async () => {
    const { user } = await requestCode();
    await user.type(codeField(), "٢٤٦");
    expect(codeField().value).toBe("246");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter all 6 digits.")).toBeTruthy();
    expect(phoneRequests()).toEqual([START]);
  });

  it("sends a new code on request; the new code signs in", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = await requestCode();
      vi.advanceTimersByTime(61_000);
      await user.click(await screen.findByRole("button", { name: "Send a new code" }));
      await screen.findByText("We sent a new code. Only the newest code works.");
      expect(phoneRequests()).toEqual([START, RESEND]);
      expect(bodiesOf(RESEND)).toEqual([{ challenge_token: "phone-challenge-1" }]);
      await user.type(codeField(), String(Number(TEST_OTP_CODE) + 1).padStart(6, "0"));
      await screen.findByText("Mobile sign-in");
    } finally {
      vi.useRealTimers();
    }
  });

  it("changes the number: back to the number step, the challenge forgotten", async () => {
    const { user, app } = await requestCode();
    await user.click(screen.getByRole("button", { name: `Change mobile number ${TEST_PHONE_LOGIN}` }));
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(app.router.state.location.search).not.toHaveProperty("step", "phone-code");
  });

  it("asks to sign in again after a refusal (403) and enters no realm", async () => {
    server.use(http.post("*/api/v1/auth/phone_otp/session", () => HttpResponse.json({ success: false, message: "x", errors: [] }, { status: 403 })));
    const { user } = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    expect((await screen.findByRole("alert")).textContent).toContain("Your session changed in another tab or window.");
    expect(storedRealm()).toBeNull();
  });

  it("does not keep a code step across a reload (?step=phone-code without a challenge)", async () => {
    backend.phoneOtpEnabled = true;
    renderApp({ path: "/sign-in?step=phone-code" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(screen.queryByRole("heading", { level: 1, name: "Check your phone" })).toBeNull();
  });
});

// Work Pulse phone_otp_sign_in.md §2.12 (owner, 2026-12-22): the number is proven
// first; only a VALID code leads to the account's session or to an account outcome.
describe("phone sign-in: after a valid code (FD-47)", () => {
  // FD-50 (owner, 2026-12-29): on the phone path, no account → the Get Started page.
  it("no account: opens Get Started (/welcome) with its choices, and enters no realm (FD-50)", async () => {
    const { user, app } = await requestCode(UNKNOWN_NATIONAL);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    expect(app.router.state.location.pathname).toBe("/welcome");
    expect(app.router.state.location.search).toEqual({});
    expect(screen.getByRole("link", { name: "Join an existing business" }).getAttribute("href")).toBe("/join");
    expect(screen.getByRole("link", { name: "My business already added me" }).getAttribute("href")).toBe("/activate");
    expect(screen.queryByRole("link", { name: "Create a new business" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 1, name: "No 3asb account uses this mobile number" })).toBeNull();

    // No phone session and no realm. After the session request that answered no_account, only
    // /welcome's own signed-out check (GET /me, no realm header) reaches Work Pulse.
    expect(backend.phoneSignedIn).toBe(false);
    expect(storedRealm()).toBeNull();
    expect(backend.realmRequests).toEqual([]);
    const after = backend.log.slice(backend.log.lastIndexOf(SESSION) + 1);
    expect(after.every((entry) => entry === "GET /api/v1/me")).toBe(true);
  });

  it("no account: the spent code step is replaced, so Back does not return to it", async () => {
    const { user, app } = await requestCode(UNKNOWN_NATIONAL);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    app.router.history.back();
    await waitFor(() => expect(app.router.state.location.pathname).toBe("/sign-in"));
    expect(app.router.state.location.search).not.toEqual({ step: "phone-code" });
    expect(screen.queryByRole("heading", { level: 1, name: "Check your phone" })).toBeNull();
  });

  it("no account: Join from Get Started opens the invite-link step, still with no session", async () => {
    const { user, app } = await requestCode(UNKNOWN_NATIONAL);
    await user.type(codeField(), TEST_OTP_CODE);
    await user.click(await screen.findByRole("link", { name: "Join an existing business" }));
    await waitFor(() => expect(app.router.state.location.pathname).toBe("/join"));
    expect(backend.phoneSignedIn).toBe(false);
    expect(storedRealm()).toBeNull();
  });

  it("an account that can't sign in by phone: says so without the reason, and offers nothing around it", async () => {
    backend.phoneAccountStates.set(UNKNOWN, "account_unavailable");
    const { user } = await requestCode(UNKNOWN_NATIONAL);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "This mobile number can't be used to sign in" });
    expect(screen.queryByRole("link", { name: /Join|Activate/ })).toBeNull();
    expect(document.querySelector("main")?.textContent).not.toMatch(/email/i);
    expect(storedRealm()).toBeNull();
  });

  it("an inactive or pending account: the same outcome screens as email", async () => {
    backend.phoneAccountStates.set(UNKNOWN, "account_inactive");
    let view = await requestCode(UNKNOWN_NATIONAL);
    await view.user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "This account isn't active" });
    view.unmount();

    backend.phoneAccountStates.set(UNKNOWN, "account_pending_activation");
    view = await requestCode(UNKNOWN_NATIONAL);
    await view.user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Activate your account first" });
    expect(screen.getByRole("link", { name: "Activate your account" }).getAttribute("href")).toBe("/activate");
    expect(storedRealm()).toBeNull();
  });

  it("an existing account (an unverified number included, made verified by Work Pulse): the session, then the realm", async () => {
    await signInByPhone();
    expect(backend.phoneSignedIn).toBe(true);
    expect(storedRealm()).toBe(PHONE_REALM);
  });
});

describe("the phone realm lifecycle", () => {
  it("signs out through DELETE phone_otp/session with the phone token, never /auth/logout, then leaves", async () => {
    const { app, user } = await signInByPhone();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });

    expect(backend.log).toContain(SIGN_OUT);
    expect(backend.log).not.toContain("DELETE /api/v1/auth/logout");
    expect(backend.writeTokens.at(-1)).toBe(backend.phoneCsrfToken);
    expect(backend.phoneSignedIn).toBe(false);
    expect(storedRealm()).toBeNull();
    expect(csrf.current()).toBeNull();
    expect(app.router.state.location.search).toMatchObject({ reason: "signed-out" });
  });

  it("keeps the realm when the phone session has ended (401 auth.api_session_ended): the sign-in screen, realm kept", async () => {
    const { app } = await signInByPhone();
    backend.phoneSignedIn = false; // ended on the server: expired, revoked or signed out elsewhere
    await app.queryClient.invalidateQueries();
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(storedRealm()).toBe(PHONE_REALM);
    expect(backend.log).not.toContain("DELETE /api/v1/auth/logout");
    expect(backend.log).not.toContain(SIGN_OUT);
    // Data cached for the ended session is gone.
    expect(app.queryClient.getQueryData(["me"])).toBeFalsy();
  });

  it("survives a restart: the stored realm is sent with the first /me and the app loads", async () => {
    window.localStorage.setItem(REALM_KEY, PHONE_REALM);
    backend.phoneOtpEnabled = true;
    backend.phoneSignedIn = true;
    renderApp({ path: "/" });
    await screen.findByText("Mobile sign-in");
    expect(backend.realmRequests[0]).toBe("GET /api/v1/me");
  });

  it("after a restart with an ended phone session, shows sign-in and still keeps the realm", async () => {
    window.localStorage.setItem(REALM_KEY, PHONE_REALM);
    backend.phoneOtpEnabled = true;
    renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(storedRealm()).toBe(PHONE_REALM);
    expect(backend.log).not.toContain("GET /api/v1/auth/csrf");
  });

  it("leaves the realm when someone signs in with a password instead", async () => {
    window.localStorage.setItem(REALM_KEY, PHONE_REALM);
    renderApp({ path: "/sign-in?step=password" });
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: /^Mobile number/ }), KNOWN_NATIONAL);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.type(await screen.findByLabelText(/^Password/), TEST_PASSWORD);
    const before = backend.realmRequests.length;
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(storedRealm()).toBeNull();
    expect(screen.queryByText("Mobile sign-in")).toBeNull();
    expect(backend.log.slice(-2)).toEqual(["GET /api/v1/auth/csrf", "GET /api/v1/me"]);
    expect(backend.realmRequests.slice(before)).toEqual([]); // the new session's /me is outside the realm
  });

  it("leaves the realm when someone signs in with an email code instead", async () => {
    window.localStorage.setItem(REALM_KEY, PHONE_REALM);
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Continue with email" }));
    await user.type(await screen.findByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Check your email" });
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(storedRealm()).toBeNull();
    expect(csrf.current()).toBe("T1");
  });

  it("still signs in when storage refuses the realm write: the realm holds for this page", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    try {
      await signInByPhone();
      expect(backend.realmRequests).toContain("GET /api/v1/me");
      expect(storedRealm()).toBeNull();
    } finally {
      setItem.mockRestore();
    }
  });
});

/**
 * FD-46 point 5 (owner, 2026-12-22): the number-then-password step is a TEMPORARY rollout
 * measure, used only while Work Pulse answers 404 (phone sign-in not offered). Once it is
 * offered, the phone path is code only (FD-44).
 */
describe("the temporary password fallback", () => {
  async function pressContinue(national = KNOWN_NATIONAL) {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), national);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    return user;
  }

  it("is used only on 404: the password step, after exactly one code request", async () => {
    await pressContinue();
    expect(await screen.findByLabelText(/^Password/)).toBeTruthy();
    expect(phoneRequests()).toEqual([START]);
  });

  it("is never reached while phone sign-in is offered: no password field or link on the phone path", async () => {
    const { user } = await requestCode();
    await user.type(codeField(), "111111");
    await screen.findByText("That code isn't right. Check it and try again.");
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
    expect(screen.queryByRole("button", { name: /password/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /password/i })).toBeNull();
  });

  it("is not reached by other failures of the code request (refused origin, unavailable channel, rate limit, server errors)", async () => {
    backend.phoneOtpEnabled = true;
    const answers = [
      // 403: Work Pulse refused the browser's Origin (only https://3asb.com is trusted in production, §2.13). The body
      // carries no detail code: `api.phone_cookie_origin_refused` is only Work Pulse's log event (CG-013).
      HttpResponse.json(standardError("forbidden", "req-403"), { status: 403 }),
      HttpResponse.json(standardError("business_rule_violation", "req-ch", [{ code: "otp.channel_unavailable" }]), { status: 422 }),
      HttpResponse.json(standardError("rate_limited", "req-rl", [{ code: "otp.rate_limited" }]), { status: 429, headers: { "Retry-After": "60" } }),
      HttpResponse.json(standardError("internal_error", "req-500"), { status: 500 }),
      HttpResponse.json(standardError("service_unavailable", "req-503"), { status: 503, headers: { "Retry-After": "30" } }),
    ];
    for (const answer of answers) {
      server.use(http.post("*/api/v1/auth/phone_otp", () => answer.clone()));
      await pressContinue();
      expect(await screen.findByRole("alert")).toBeTruthy();
      expect(screen.queryByLabelText(/^Password/)).toBeNull();
      cleanup();
    }
  });

  it("lasts only for the page: on the next load a server that offers phone sign-in gets the code path", async () => {
    await pressContinue();
    await screen.findByLabelText(/^Password/);
    cleanup();
    resetPhoneCodeAvailability(); // what a new page load does (the flag is memory only)
    backend.phoneOtpEnabled = true;
    await pressContinue();
    expect(await screen.findByRole("heading", { level: 1, name: "Check your phone" })).toBeTruthy();
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
  });
});

/**
 * A refused code request (CG-013). Work Pulse answers the phone start with 403 when it refuses the
 * request before any session or account is looked at: the browser's Origin is not the one it trusts
 * (production: https://3asb.com, §2.13), or Fetch Metadata says cross-site. The start uses no Rails
 * session or CSRF token, so "your session changed in another tab" would be untrue there. The body has
 * no machine-readable reason (the real answer is `forbidden` with no details), so every 403 on the
 * start gets the same neutral words, with the reference for support.
 */
describe("phone sign-in: a refused code request (403)", () => {
  const SESSION_CHANGED = "Your session changed in another tab or window.";
  const NOT_HERE = "Sign-in by code isn't available here right now.";

  /** The real 403 body Work Pulse sends for a refused Origin: code forbidden, no details. Counts the starts. */
  let starts = 0;
  const refused = (requestId = "req-origin") => {
    starts = 0;
    return http.post("*/api/v1/auth/phone_otp", () => {
      starts += 1;
      return HttpResponse.json(standardError("forbidden", requestId), { status: 403 });
    });
  };

  async function pressContinue(locale: "en" | "ar" = "en") {
    backend.phoneOtpEnabled = true;
    renderApp({ path: "/sign-in", locale });
    await screen.findByRole("heading", { level: 1, name: locale === "en" ? "Sign in to 3asb" : "تسجيل الدخول إلى عصب" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: locale === "en" ? /^Mobile number/ : /رقم الجوال/ }), KNOWN_NATIONAL);
    await user.click(screen.getByRole("button", { name: locale === "en" ? "Continue" : "متابعة" }));
    return user;
  }

  it("says sign-in by code isn't available here, not that the session changed, and keeps the reference", async () => {
    server.use(refused("req-origin"));
    await pressContinue();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(NOT_HERE);
    expect(alert.textContent).not.toContain(SESSION_CHANGED);
    expect(alert.textContent).toContain("req-origin"); // the Rails request_id, for support and the server log
    // Still on the number: no code step, no password fallback (403 is not "offered nowhere"), no realm.
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeTruthy();
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
    expect(starts).toBe(1); // one request, never retried: each start may send a message
    expect(storedRealm()).toBeNull();
  });

  it("says it in Arabic too, with the same reference", async () => {
    server.use(refused("req-origin-ar"));
    await pressContinue("ar");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("تسجيل الدخول بالرمز غير متاح هنا حاليًا.");
    expect(alert.textContent).toContain("req-origin-ar");
  });

  it("leaves every other failure of the code request as it was", async () => {
    const cases = [
      {
        answer: HttpResponse.json(standardError("business_rule_violation", "req-ch", [{ code: "otp.channel_unavailable" }]), { status: 422 }),
        words: "Codes can't be sent to mobile numbers right now. Try again later.",
        reference: "req-ch",
      },
      {
        answer: HttpResponse.json(standardError("rate_limited", "req-rl", [{ code: "otp.rate_limited" }]), { status: 429, headers: { "Retry-After": "60" } }),
        words: "Too many attempts. Try again in 60 seconds.",
        reference: "req-rl",
      },
      { answer: HttpResponse.json(standardError("internal_error", "req-500"), { status: 500 }), words: commonCatalogs.en.errors.internal_error, reference: "req-500" },
      {
        answer: HttpResponse.json(standardError("service_unavailable", "req-503"), { status: 503, headers: { "Retry-After": "30" } }),
        words: commonCatalogs.en.errors.service_unavailable,
        reference: "req-503",
      },
    ];
    for (const { answer, words, reference } of cases) {
      server.use(http.post("*/api/v1/auth/phone_otp", () => answer.clone()));
      await pressContinue();
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(words);
      expect(alert.textContent).toContain(reference);
      expect(alert.textContent).not.toContain(NOT_HERE);
      cleanup();
    }
  });

  it("still sends a 404 to the password fallback, where a refused login (403) still says the session changed", async () => {
    // 404: phone sign-in offered nowhere → the temporary password step (FD-46 point 5), unchanged.
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), KNOWN_NATIONAL);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    // Password login's 403 is the Rails CSRF refusal (a stale token from another tab): its words stay.
    server.use(http.post("*/api/v1/auth/login", () => HttpResponse.json(standardError("forbidden", "req-login"), { status: 403 })));
    await user.type(await screen.findByLabelText(/^Password/), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(SESSION_CHANGED);
    expect(alert.textContent).not.toContain(NOT_HERE);
  });

  it("still asks to sign in again when the code itself is refused (403 on the session request)", async () => {
    server.use(http.post("*/api/v1/auth/phone_otp/session", () => HttpResponse.json(standardError("forbidden", "req-sess"), { status: 403 })));
    const view = await requestCode();
    await view.user.type(codeField(), TEST_OTP_CODE);
    expect((await screen.findByRole("alert")).textContent).toContain(SESSION_CHANGED);
  });
});
