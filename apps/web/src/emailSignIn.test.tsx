/**
 * Email one-time-code sign-in and the account outcomes, against the fake Work
 * Pulse (test/backend.ts), which follows EmailOtpsController's contract
 * (authentication_modernization.md §4–§7). MOCKED ONLY: no email is sent and no
 * real Work Pulse is exercised here.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { csrf } from "./api/client";
import { backend, server } from "./test/backend";
import { standardError, TEST_LOGIN, TEST_OTP_CODE } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

const START = "POST /api/v1/auth/email_otp";
const RESEND = "POST /api/v1/auth/email_otp/resend";
const SESSION = "POST /api/v1/auth/email_otp/session";
const UNKNOWN = "nobody@example.test";

const emailRequests = () => backend.log.filter((entry) => entry.includes("/auth/email_otp"));
const bodiesOf = (route: string) => backend.bodies.filter((entry) => entry.route === route).map((entry) => entry.body);

const COPY = {
  en: { heading: "Sign in to 3asb", withEmail: "Continue with email", email: /^Email/ },
  ar: { heading: "تسجيل الدخول إلى عصب", withEmail: "المتابعة بالبريد الإلكتروني", email: /^البريد الإلكتروني/ },
} as const;

/** The first screen (mobile number) → Continue with email → the email step. */
async function openSignIn(path = "/sign-in", locale: "en" | "ar" = "en", strict = false) {
  const view = renderApp({ path, locale, strict });
  const copy = COPY[locale];
  await screen.findByRole("heading", { level: 1, name: copy.heading });
  await userEvent.setup().click(screen.getByRole("button", { name: copy.withEmail }));
  await screen.findByRole("textbox", { name: copy.email });
  return view;
}

/** Email → Continue → the code step. */
async function requestCode(email = TEST_LOGIN, user = userEvent.setup()) {
  await user.type(screen.getByRole("textbox", { name: /^Email/ }), email);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Check your email" });
  return user;
}

const codeField = () => screen.getByRole("textbox", { name: /^6-digit code/ }) as HTMLInputElement;

describe("email sign-in: the request step", () => {
  it("checks the address's shape before sending anything", async () => {
    await openSignIn();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter your email.")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter an email address, such as name@example.com.")).toBeTruthy();
    expect(emailRequests()).toEqual([]);
  });

  it("sends the address with the CSRF token and shows the same words whether or not an account uses it", async () => {
    const { app } = await openSignIn();
    await requestCode(TEST_LOGIN);
    expect(backend.log.slice(-2)).toEqual(["GET /api/v1/auth/csrf", START]);
    expect(bodiesOf(START)).toEqual([{ email: TEST_LOGIN }]);
    expect(backend.writeTokens).toEqual(["T0"]);
    const known = screen.getByRole("main").textContent?.replaceAll(TEST_LOGIN, "<email>");
    expect(screen.getByText(/If ⁦owner@example\.test⁩ can be used to sign in, we've sent a 6-digit code to it\./)).toBeTruthy();
    expect(app.router.state.location.search).toEqual({ step: "code" });

    // An address no account uses: the same request, the same step, the same words.
    await userEvent.setup().click(screen.getByRole("button", { name: `Change email ${TEST_LOGIN}` }));
    const field = await screen.findByRole("textbox", { name: /^Email/ });
    await userEvent.setup().clear(field);
    await requestCode(UNKNOWN);
    const unknown = screen.getByRole("main").textContent?.replaceAll(UNKNOWN, "<email>");
    expect(unknown).toBe(known);
    expect(bodiesOf(START)).toEqual([{ email: TEST_LOGIN }, { email: UNKNOWN }]);
  });

  it("sends one request however fast the button is pressed", async () => {
    let release: () => void = () => {};
    server.use(
      http.post("*/api/v1/auth/email_otp", async () => {
        backend.log.push(START);
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json(standardError("internal_error", "req-slow"), { status: 500 });
      }),
    );
    await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    const button = screen.getByRole("button", { name: "Continue" });
    await user.click(button);
    await screen.findByRole("button", { name: "Sending code…" });
    await user.click(screen.getByRole("button", { name: "Sending code…" }));
    await user.keyboard("{Enter}");
    release();
    await screen.findByRole("alert");
    expect(emailRequests()).toEqual([START]);
  });

  it("explains a rate limit with the server's wait", async () => {
    server.use(
      http.post("*/api/v1/auth/email_otp", () =>
        HttpResponse.json(standardError("rate_limited", "req-429"), { status: 429, headers: { "Retry-After": "900" } }),
      ),
    );
    await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts. Try again in 900 seconds.");
  });

  it("says when the server cannot be reached", async () => {
    server.use(http.post("*/api/v1/auth/email_otp", () => HttpResponse.error()));
    await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toContain("You're offline, or the server can't be reached.");
  });

  it("says plainly when email codes can't be sent, without offering another channel", async () => {
    server.use(
      http.post("*/api/v1/auth/email_otp", () =>
        HttpResponse.json(standardError("business_rule_violation", "req-ch", [{ code: "otp.channel_unavailable" }]), { status: 422 }),
      ),
    );
    await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Email codes can't be sent right now. Try again later.");
  });

  it("goes to the password fallback, email filled in, when email sign-in is off on this server (404)", async () => {
    backend.emailOtpEnabled = false;
    const { app } = await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Signing in with an email code isn't available yet. Sign in with your password.")).toBeTruthy();
    expect((screen.getByRole("textbox", { name: /^Email/ }) as HTMLInputElement).value).toBe(TEST_LOGIN);
    expect(screen.queryByRole("button", { name: "Sign in with an email code" })).toBeNull();
    expect(app.router.state.location.search).toEqual({ step: "password" });

    // From then on, "Continue with email" goes straight to the password fallback.
    app.router.history.back();
    await screen.findByRole("textbox", { name: /^Mobile number/ });
    await user.click(screen.getByRole("button", { name: "Continue with email" }));
    expect(await screen.findByText("Signing in with an email code isn't available yet. Sign in with your password.")).toBeTruthy();
    expect(emailRequests()).toEqual([START]);
  });
});

describe("email sign-in under StrictMode (as in development)", () => {
  it("follows the answer after StrictMode's mount rehearsal: a code, a 404 fallback, and a sign-in", async () => {
    await openSignIn("/sign-in", "en", true);
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
  });

  it("goes to the password fallback on a 404 under StrictMode", async () => {
    backend.emailOtpEnabled = false;
    await openSignIn("/sign-in", "en", true);
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Signing in with an email code isn't available yet. Sign in with your password.")).toBeTruthy();
  });
});

describe("email sign-in: the code step", () => {
  it("signs in with a pasted code through the cookie session, never the mobile token endpoint", async () => {
    const { app, tab } = await openSignIn("/branches");
    const user = await requestCode();
    codeField().focus();
    await user.paste(TEST_OTP_CODE); // all six digits at once: sent without pressing Sign in
    await screen.findByRole("heading", { level: 1, name: "Branches" });

    // csrf (T0) → session with T0 → csrf again (T1) → /me
    expect(backend.log.slice(-4)).toEqual(["GET /api/v1/auth/csrf", SESSION, "GET /api/v1/auth/csrf", "GET /api/v1/me"]);
    expect(bodiesOf(SESSION)).toEqual([{ challenge_token: "email-challenge-1", otp_code: TEST_OTP_CODE }]);
    expect(backend.log).not.toContain("POST /api/v1/auth/email_otp/tokens");
    expect(csrf.current()).toBe("T1");
    expect(tab.posted).toEqual([{ type: "signed-in" }]);
    expect(app.router.state.location.pathname).toBe("/branches");

    // Nothing of the attempt is kept: not in storage, not in the query cache.
    const stored = JSON.stringify({ ...window.localStorage }) + JSON.stringify({ ...window.sessionStorage });
    expect(stored).not.toContain(TEST_OTP_CODE);
    expect(stored).not.toContain("email-challenge");
    const cache = JSON.stringify(app.queryClient.getMutationCache().getAll().map((mutation) => mutation.state));
    expect(cache).not.toContain(TEST_OTP_CODE);
  });

  it("takes typed digits one by one, converts Arabic-Indic digits, and keeps the field left to right", async () => {
    await openSignIn();
    const user = await requestCode();
    const field = codeField();
    expect(field.getAttribute("autocomplete")).toBe("one-time-code");
    expect(field.getAttribute("inputmode")).toBe("numeric");
    expect(field.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    await user.type(field, "٢٤٦");
    expect(field.value).toBe("246");
    expect(emailRequests()).toEqual([START]); // an incomplete code is never sent
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter all 6 digits.")).toBeTruthy();
    expect(emailRequests()).toEqual([START]);
  });

  it("clears a wrong code, says so at the field, returns focus to it, and then accepts the right one", async () => {
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), "111111");
    expect(await screen.findByText("That code isn't right. Check it and try again.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(codeField()));
    expect(codeField().value).toBe("");
    expect(codeField().getAttribute("aria-invalid")).toBe("true");
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
  });

  it("sends a complete code once: Sign in pressed again while checking sends nothing more", async () => {
    let release: () => void = () => {};
    server.use(
      http.post("*/api/v1/auth/email_otp/session", async () => {
        backend.log.push(SESSION);
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json(standardError("business_rule_violation", "req-otp", [{ code: "otp.invalid" }]), { status: 422 });
      }),
    );
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), "111111");
    await screen.findByRole("button", { name: "Signing in…" });
    await user.click(screen.getByRole("button", { name: "Signing in…" }));
    release();
    await screen.findByText("That code isn't right. Check it and try again.");
    expect(emailRequests().filter((entry) => entry === SESSION)).toHaveLength(1);
  });

  it.each([
    ["otp.expired", "This code has expired. Ask for a new one.", false],
    ["otp.locked", "Too many wrong codes. Start again to get a new one.", true],
    ["otp.not_found", "This verification has ended. Start again.", true],
  ])("explains %s", async (reason, message, restart) => {
    server.use(
      http.post("*/api/v1/auth/email_otp/session", () =>
        HttpResponse.json(standardError("business_rule_violation", "req-otp", [{ code: reason }]), { status: 422 }),
      ),
    );
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(message);
    expect(within(alert).queryByRole("button", { name: "Start again" }) !== null).toBe(restart);
    if (restart) {
      await user.click(within(alert).getByRole("button", { name: "Start again" }));
      await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    }
  });

  it("asks to sign in again after a CSRF refusal (403) and reads a fresh token next time", async () => {
    server.use(http.post("*/api/v1/auth/email_otp/session", () => HttpResponse.json({ success: false, message: "x", errors: [] }, { status: 403 })));
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    expect((await screen.findByRole("alert")).textContent).toContain("Your session changed in another tab or window.");
    expect(csrf.current()).toBeNull();
  });

  it("shows the server's expiry and resend wait, and how many new codes are left", async () => {
    await openSignIn();
    await requestCode();
    expect(screen.getByText(/The code expires in ⁦(5:00|4:59)⁩\./)).toBeTruthy();
    expect(screen.getByText(/Send a new code in ⁦(1:00|0:59)⁩/)).toBeTruthy();
    expect(screen.getByText("3 new codes left")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
  });

  it("resends with the escalating waits the server returns, until none are left", async () => {
    backend.emailCooldowns = [0, 0, 0];
    await openSignIn();
    const user = await requestCode();
    for (const left of ["2 new codes left", "1 new code left"]) {
      await user.click(screen.getByRole("button", { name: "Send a new code" }));
      expect(await screen.findByText("We sent a new code. Only the newest code works.")).toBeTruthy();
      expect(screen.getByText(left)).toBeTruthy();
    }
    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByText("You can't ask for more codes for this sign-in. Start again to get a new code.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
    expect(bodiesOf(RESEND)).toEqual(Array(3).fill({ challenge_token: "email-challenge-1" }));
  });

  it("shows the second wait (120 s) after the first resend", async () => {
    backend.emailCooldowns = [0, 120, 300];
    await openSignIn();
    const user = await requestCode();
    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByText(/Send a new code in ⁦(2:00|1:59)⁩/)).toBeTruthy();
  });

  it("follows the server's cooldown (429 otp.cooldown, Retry-After) rather than its own clock", async () => {
    backend.emailCooldowns = [0, 0, 0];
    server.use(
      http.post("*/api/v1/auth/email_otp/resend", () =>
        HttpResponse.json(standardError("rate_limited", "req-cool", [{ code: "otp.cooldown" }]), { status: 429, headers: { "Retry-After": "45" } }),
      ),
    );
    await openSignIn();
    const user = await requestCode();
    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByText(/Send a new code in ⁦(0:45|0:44)⁩/)).toBeTruthy();
  });

  it("changes the email: back to the email step with the address kept and the challenge forgotten", async () => {
    const { app } = await openSignIn();
    const user = await requestCode();
    await user.click(screen.getByRole("button", { name: `Change email ${TEST_LOGIN}` }));
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect((screen.getByRole("textbox", { name: /^Email/ }) as HTMLInputElement).value).toBe(TEST_LOGIN);
    expect(app.router.state.location.search).toEqual({ step: "email" });
    // Forward cannot bring the old challenge back.
    app.router.history.forward();
    await waitFor(() => expect(app.router.state.location.search).toEqual({ step: "email" }));
    expect(screen.queryByRole("heading", { level: 1, name: "Check your email" })).toBeNull();
  });

  it("goes back to the email step with the browser's Back button, and Forward does not restore the code step", async () => {
    const { app } = await openSignIn();
    await requestCode();
    app.router.history.back();
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect((screen.getByRole("textbox", { name: /^Email/ }) as HTMLInputElement).value).toBe(TEST_LOGIN);
    expect(app.router.state.location.search).toEqual({ step: "email" });
    app.router.history.forward();
    await waitFor(() => expect(app.router.state.location.search).toEqual({ step: "email" }));
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeTruthy();
  });

  it("does not keep a code step across a reload (?step=code without a challenge): the email step instead", async () => {
    const { app } = renderApp({ path: "/sign-in?step=code" });
    await waitFor(() => expect(app.router.state.location.search).toEqual({ step: "email" }));
    expect(screen.getByRole("textbox", { name: /^Email/ })).toBeTruthy();
  });

  it("works in Arabic: the address and the code stay left to right", async () => {
    await openSignIn("/sign-in", "ar");
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^البريد الإلكتروني/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "متابعة" }));
    await screen.findByRole("heading", { level: 1, name: "تحقّق من بريدك الإلكتروني" });
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    expect(screen.getByText(TEST_LOGIN, { selector: "span" }).getAttribute("dir")).toBe("ltr");
    const field = screen.getByRole("textbox", { name: /^الرمز المكوّن من 6 أرقام/ });
    expect(field.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("يتبقّى 3 رموز جديدة")).toBeTruthy();
  });
});

describe("email sign-in: account outcomes after a valid code", () => {
  // FD-51 (owner, 2026-12-29): as on the phone path (FD-50), no account → the Get Started page.
  it("unknown email: opens Get Started (/welcome) with its choices, and signs no one in (FD-51)", async () => {
    const { app } = await openSignIn();
    const user = await requestCode(UNKNOWN);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    expect(app.router.state.location.pathname).toBe("/welcome");
    expect(app.router.state.location.search).toEqual({});
    expect(screen.getByRole("link", { name: "Join an existing business" }).getAttribute("href")).toBe("/join");
    expect(screen.queryByRole("link", { name: "Create a new business" })).toBeNull();
    const create = screen.getByRole("heading", { name: "Create a new business" }).closest("li");
    expect(create?.textContent).toContain("Not available yet");
    expect(screen.queryByRole("heading", { level: 1, name: "No 3asb account uses this email" })).toBeNull();
    // The address is not carried to /welcome: nothing on the page depends on it.
    expect(screen.getByRole("main").textContent).not.toContain(UNKNOWN);

    // No session and no token: after the session request, only /welcome's own signed-out check.
    expect(backend.signedIn).toBe(false);
    const after = backend.log.slice(backend.log.lastIndexOf(SESSION) + 1);
    expect(after.every((entry) => entry === "GET /api/v1/me")).toBe(true);
  });

  it("unknown email: the spent code step is replaced, so Back does not return to it", async () => {
    const { app } = await openSignIn();
    const user = await requestCode(UNKNOWN);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    app.router.history.back();
    await waitFor(() => expect(app.router.state.location.pathname).toBe("/sign-in"));
    expect(app.router.state.location.search).not.toEqual({ step: "code" });
    expect(screen.queryByRole("heading", { level: 1, name: "Check your email" })).toBeNull();
  });

  it("the join link opens the invite-link step", async () => {
    const { app } = await openSignIn();
    const user = await requestCode(UNKNOWN);
    await user.type(codeField(), TEST_OTP_CODE);
    await user.click(await screen.findByRole("link", { name: "Join an existing business" }));
    await waitFor(() => expect(app.router.state.location.pathname).toBe("/join"));
  });

  it("inactive account: says so and whom to ask, with no way around it", async () => {
    backend.emailAccounts.set(TEST_LOGIN, "account_inactive");
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "This account isn't active" });
    expect(screen.getByText(/Ask your business owner or an administrator to reactivate it/)).toBeTruthy();
    expect(screen.queryAllByRole("link").length).toBeGreaterThan(0); // the layout's and legal links only
    expect(screen.queryByRole("link", { name: /Join|Activate/ })).toBeNull();
    expect(backend.signedIn).toBe(false);
  });

  it("pending activation: offers activation when Work Pulse says it is available", async () => {
    backend.emailAccounts.set(TEST_LOGIN, "account_pending_activation");
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Activate your account first" });
    expect(screen.getByRole("link", { name: "Activate your account" }).getAttribute("href")).toBe("/activate");
  });

  it("pending activation: asks for an invite when activation is not available for the business", async () => {
    server.use(
      http.post("*/api/v1/auth/email_otp/session", () => {
        const body = standardError("business_rule_violation", "req-p");
        const details = [{ code: "auth.account_pending_activation", next_steps: [{ action: "activate_account", available: false }] }];
        return HttpResponse.json({ ...body, error: { ...body.error, details } }, { status: 422 });
      }),
    );
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Activate your account first" });
    expect(screen.queryByRole("link", { name: "Activate your account" })).toBeNull();
    expect(screen.getByText("Ask your business owner or an administrator to send you an activation invite.")).toBeTruthy();
  });

  it("unconfirmed email on the account: explains without details", async () => {
    backend.emailAccounts.set(TEST_LOGIN, "account_unavailable");
    await openSignIn();
    const user = await requestCode();
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "This email can't be used to sign in yet" });
    expect(screen.getByRole("main").textContent).not.toContain("server text");
  });

  it("no account without next_steps still opens Get Started, and signs no one in", async () => {
    server.use(
      http.post("*/api/v1/auth/email_otp/session", () =>
        HttpResponse.json(standardError("business_rule_violation", "req-n", [{ code: "auth.no_account" }]), { status: 422 }),
      ),
    );
    const { app } = await openSignIn();
    const user = await requestCode(UNKNOWN);
    await user.type(codeField(), TEST_OTP_CODE);
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    expect(app.router.state.location.pathname).toBe("/welcome");
    expect(backend.signedIn).toBe(false);
  });
});

describe("password fallback", () => {
  it("is not linked from the email step, which keeps its field, Continue and the way back to the mobile number", async () => {
    await openSignIn();
    expect(screen.queryByRole("button", { name: "Use password instead" })).toBeNull();
    expect(screen.queryByText("Use password instead")).toBeNull();
    expect(screen.getByRole("textbox", { name: /^Email/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue with mobile number" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Use mobile number instead" })).toBeNull(); // the old text link is gone
  });

  it("still opens at ?step=password, says it is being phased out, and signs in through /auth/login", async () => {
    renderApp({ path: "/sign-in?step=password" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Use email instead" }));
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/Signing in with a password is being phased out/)).toBeTruthy();
    await user.type(screen.getByLabelText(/^Password/), "synthetic-password-1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(backend.log).toContain("POST /api/v1/auth/login");
  });

  it("says plainly when Work Pulse has switched password sign-in off (403 auth.password_login_disabled)", async () => {
    server.use(
      http.post("*/api/v1/auth/login", () =>
        HttpResponse.json(standardError("forbidden", "req-pw", [{ code: "auth.password_login_disabled" }]), { status: 403 }),
      ),
    );
    renderApp({ path: "/sign-in?step=password" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Use email instead" }));
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.type(await screen.findByLabelText(/^Password/), "synthetic-password-1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Signing in with a password is no longer available. Continue with email or Google instead.");
    expect(alert.textContent).not.toContain("session changed");
  });

  it("goes to email sign-in from the fallback, and Back returns to the fallback", async () => {
    const { app } = renderApp({ path: "/sign-in?step=password" });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Sign in with an email code" }));
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(app.router.state.location.search).toEqual({ step: "email" });
    expect(screen.queryByRole("button", { name: "Use password instead" })).toBeNull();
    app.router.history.back();
    await screen.findByRole("button", { name: "Sign in with an email code" });
    expect(app.router.state.location.search).toEqual({ step: "password" });
  });
});

describe("the first screen: mobile number, then email and Google as alternatives", () => {
  it("opens on the mobile number: field, primary Continue, 'or', then Continue with email; no Get started; nothing sent", async () => {
    const { app } = renderApp({ path: "/sign-in" });
    const heading = await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const before = backend.log.length;
    expect(app.router.state.location.search).toEqual({});
    // One entry point for everyone (FD-51): the words do not assume an account.
    expect(screen.getByText("Enter your mobile number and we'll send you a sign-in code.")).toBeTruthy();
    const phone = screen.getByRole("textbox", { name: /^Mobile number/ });
    expect(phone.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    expect(screen.getByRole("combobox", { name: "Country code" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /^Email/ })).toBeNull();

    const main = screen.getByRole("main");
    const order = [
      heading,
      phone,
      screen.getByRole("button", { name: "Continue" }),
      within(main).getByText("or"),
      screen.getByRole("button", { name: "Continue with email" }),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "Continue" }).getAttribute("data-variant")).toBe("primary");
    expect(screen.getByRole("button", { name: "Continue with email" }).getAttribute("data-variant")).toBe("quiet");
    // The password-with-email switch and its deprecation notice are not on the first screen.
    expect(screen.queryByRole("button", { name: "Use email instead" })).toBeNull();
    expect(screen.queryByText(/being phased out/)).toBeNull();
    // No separate "New to 3asb? Get started" choice before the contact is entered (FD-51).
    expect(screen.queryByRole("link", { name: "Get started" })).toBeNull();
    expect(screen.queryByText("New to 3asb?")).toBeNull();
    expect(backend.log.slice(before)).toEqual([]);
  });

  it("in Arabic: the neutral intro and no Get started link (FD-51)", async () => {
    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    expect(screen.getByText("أدخل رقم جوالك وسنرسل إليك رمز دخول.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "ابدأ الآن" })).toBeNull();
    expect(screen.queryByText("جديد على عصب؟")).toBeNull();
  });

  it("Continue with email opens the email step (?step=email), sending nothing, and Back returns to the mobile number", async () => {
    const { app } = renderApp({ path: "/sign-in?redirect=%2Fbranches" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    const before = backend.log.length;
    await user.click(screen.getByRole("button", { name: "Continue with email" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(screen.getByText("Enter your email and we'll send you a sign-in code.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(app.router.state.location.search).toEqual({ redirect: "/branches", step: "email" });
    expect(backend.log.slice(before)).toEqual([]);

    app.router.history.back();
    await screen.findByRole("textbox", { name: /^Mobile number/ });
    expect(app.router.state.location.search).toEqual({ redirect: "/branches" });
    app.router.history.forward();
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(app.router.state.location.search).toEqual({ redirect: "/branches", step: "email" });

    await user.click(screen.getByRole("button", { name: "Continue with mobile number" }));
    await screen.findByRole("textbox", { name: /^Mobile number/ });
    expect(app.router.state.location.search).toEqual({ redirect: "/branches" });
  });

  it("keeps an email typed before going to the mobile number, for coming back to it", async () => {
    await openSignIn();
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue with mobile number" }));
    await user.click(await screen.findByRole("button", { name: "Continue with email" }));
    expect(((await screen.findByRole("textbox", { name: /^Email/ })) as HTMLInputElement).value).toBe(TEST_LOGIN);
    expect(emailRequests()).toEqual([]); // switching method sends nothing
  });

  it.each([
    { locale: "en" as const, submit: "Continue", or: "or", phone: "Continue with mobile number", email: /^Email/ },
    { locale: "ar" as const, submit: "متابعة", or: "أو", phone: "المتابعة برقم الجوال", email: /^البريد الإلكتروني/ },
  ])("the email step mirrors the mobile screen's pattern in $locale: Continue, 'or', then the other method", async (copy) => {
    await openSignIn("/sign-in", copy.locale);
    const order = [
      screen.getByRole("textbox", { name: copy.email }),
      screen.getByRole("button", { name: copy.submit }),
      within(screen.getByRole("main")).getByText(copy.or),
      screen.getByRole("button", { name: copy.phone }),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(order[1]!.getAttribute("data-variant")).toBe("primary");
    expect(order[3]!.getAttribute("data-variant")).toBe("quiet");
    expect(order[3]!.getAttribute("data-block")).toBe("true");
    expect(order[0]!.getAttribute("dir")).toBe("ltr");
  });

  it("opens each step from its address: ?step=email and ?step=password", async () => {
    const first = renderApp({ path: "/sign-in?step=email" });
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(screen.queryByRole("button", { name: "Use password instead" })).toBeNull();
    first.unmount();

    renderApp({ path: "/sign-in?step=password" });
    await screen.findByRole("button", { name: "Sign in with an email code" });
    expect(screen.getByRole("textbox", { name: /^Mobile number/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use email instead" })).toBeTruthy();
  });

  it("shows why sign-in is showing (?reason) on the first screen", async () => {
    renderApp({ path: "/sign-in?reason=expired" });
    expect(await screen.findByText("Your session has ended. Sign in again to continue.")).toBeTruthy();
  });

  it("works in Arabic: the page mirrors, the number stays left to right, the alternatives read in Arabic", async () => {
    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    expect(screen.getByRole("textbox", { name: /^رقم الجوال/ }).closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    expect(screen.getByRole("button", { name: "متابعة" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" })).toBeTruthy();
  });
});
