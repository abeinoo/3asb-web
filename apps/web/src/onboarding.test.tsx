import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import arLockup from "../../../docs/brand/identity/logo-v1/svg/lockup-ar-horizontal-black.svg";
import enLockup from "../../../docs/brand/identity/logo-v1/svg/lockup-en-horizontal-black.svg";
import { csrf } from "./api/client";
import { backend, otpFailure, server } from "./test/backend";
import { otpChallenge, standardError, TEST_INVITE_TOKEN, TEST_OTP_CODE } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

const bodyOf = (route: string) => backend.bodies.filter((entry) => entry.route === route).at(-1)?.body;

describe("New to 3asb", () => {
  it("is reachable from sign-in and offers only what Work Pulse supports", async () => {
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await userEvent.setup().click(screen.getByRole("link", { name: "Get started" }));
    await screen.findByRole("heading", { level: 1, name: "Get started with 3asb" });
    expect(app.router.state.location.pathname).toBe("/welcome");

    // Joining comes first: it is how most people start.
    const links = within(within(screen.getByRole("main")).getByRole("list")).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Join an existing business", "/join"],
      ["My business already added me", "/activate"],
    ]);
    // Creating a business is not in the API: stated, with nothing to press.
    const register = screen.getByRole("heading", { name: "Create a new business" }).closest("li")!;
    expect(within(register).queryByRole("link")).toBeNull();
    expect(within(register).queryByRole("button")).toBeNull();
    expect(within(register).getByText("Not available yet")).toBeTruthy();
    expect(within(register).getByText("Business sign-up isn't available in 3asb yet.")).toBeTruthy();
  });

  it("sends a signed-in user to the app instead", async () => {
    backend.signedIn = true;
    const { app } = renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(app.router.state.location.pathname).toBe("/");
  });
});

describe("activation", () => {
  async function startWithPhone() {
    const rendered = renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("radio", { name: "WhatsApp" }));
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { level: 1, name: "Check your messages" });
    return { ...rendered, user };
  }

  it("goes from number to code to password and signs in, with the CSRF token re-read", async () => {
    const { user, app, tab } = await startWithPhone();
    expect(bodyOf("POST /api/v1/auth/activation")).toEqual({ identifier: "+201012345678", channel: "whatsapp" });
    // Same words whether or not an account is waiting: never "we sent a code to …".
    expect(screen.queryByText(/We sent a code to/)).toBeNull();
    expect(screen.getByText(/If this matches an account waiting for setup/)).toBeTruthy();

    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), "٢٤٦٨١٠");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { level: 1, name: "Choose a password" });
    expect(bodyOf("POST /api/v1/auth/activation/verify")).toEqual({ challenge_token: "act-challenge", otp_code: TEST_OTP_CODE });

    await user.type(screen.getByLabelText(/^New password/), "synthetic-password-2");
    await user.type(screen.getByLabelText(/^Confirm password/), "synthetic-password-2");
    await user.click(screen.getByRole("button", { name: "Finish and sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });

    expect(bodyOf("POST /api/v1/auth/activation/complete")).toEqual({
      activation_token: "act-grant",
      password: "synthetic-password-2",
      password_confirmation: "synthetic-password-2",
    });
    expect(csrf.current()).toBe("T1");
    expect(app.router.state.location.pathname).toBe("/");
    expect(tab.posted).toEqual([{ type: "signed-in" }]);
  });

  it("checks the confirmation locally and shows Work Pulse's password rule on the field", async () => {
    const { user } = await startWithPhone();
    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), TEST_OTP_CODE);
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { level: 1, name: "Choose a password" });

    await user.type(screen.getByLabelText(/^New password/), "short");
    await user.type(screen.getByLabelText(/^Confirm password/), "shorter");
    const before = backend.log.length;
    await user.click(screen.getByRole("button", { name: "Finish and sign in" }));
    expect(await screen.findByText("The passwords don't match.")).toBeTruthy();
    expect(backend.log.slice(before)).toEqual([]);

    await user.clear(screen.getByLabelText(/^Confirm password/));
    await user.type(screen.getByLabelText(/^Confirm password/), "short");
    await user.click(screen.getByRole("button", { name: "Finish and sign in" }));
    expect(await screen.findByText("Password is too short (minimum is 8 characters)")).toBeTruthy();
  });

  it("translates a wrong code, and offers a new code", async () => {
    const { user } = await startWithPhone();
    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), "000000");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("That code isn't right.");
    expect(alert.textContent).not.toContain("server text");

    await user.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(await screen.findByText("We sent a new code.")).toBeTruthy();
    expect(bodyOf("POST /api/v1/auth/activation/resend")).toEqual({ challenge_token: "act-challenge" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("waits for resend_available_at before offering a new code", async () => {
    server.use(
      http.post("*/api/v1/auth/activation", () =>
        HttpResponse.json(otpChallenge("act-challenge", { resend_available_at: new Date(Date.now() + 45_000).toISOString() }), { status: 202 }),
      ),
    );
    await startWithPhone();
    expect(screen.getByText(/You can ask for a new code in 4\d seconds\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send a new code" })).toBeNull();
  });

  it("offers to start again when the verification has ended", async () => {
    server.use(http.post("*/api/v1/auth/activation/verify", () => otpFailure("not_found")));
    const { user } = await startWithPhone();
    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), TEST_OTP_CODE);
    await user.click(screen.getByRole("button", { name: "Verify" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This verification has ended. Start again.");
    await user.click(within(alert).getByRole("button", { name: "Start again" }));
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    expect((screen.getByRole("textbox", { name: /^Mobile number/ }) as HTMLInputElement).value).toBe("010 1234 5678");
  });

  it("explains an unavailable channel (the state on a server with no live messaging)", async () => {
    server.use(http.post("*/api/v1/auth/activation", () => otpFailure("channel_unavailable")));
    renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This way of sending codes isn't available right now.");
    expect(alert.textContent).toContain("req-otp");
  });

  it("gives the wait for a rate limit, and a plain message for the CAPTCHA threshold", async () => {
    server.use(
      http.post("*/api/v1/auth/activation", () =>
        HttpResponse.json(standardError("rate_limited", "req-429", [{ code: "otp.cooldown" }]), { status: 429, headers: { "Retry-After": "20" } }),
      ),
    );
    renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Too many attempts. Try again in 20 seconds.");

    server.use(http.post("*/api/v1/auth/activation", () => otpFailure("captcha_required", 429)));
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect((await screen.findByText(/Too many requests from your network/)).closest('[role="alert"]')).toBeTruthy();
  });

  it("with an email, sends by email and asks no channel question", async () => {
    renderApp({ path: "/activate" });
    await screen.findByRole("heading", { level: 1, name: "Set up your account" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Use email instead" }));
    expect(screen.queryByRole("radiogroup")).toBeNull();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), "new.person@example.test");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { level: 1, name: "Check your messages" });
    expect(bodyOf("POST /api/v1/auth/activation")).toEqual({ identifier: "new.person@example.test", channel: "email" });
  });
});

describe("joining with an invite link", () => {
  it("checks a pasted link, collects details, verifies the code and says the request was sent", async () => {
    renderApp({ path: "/join" });
    // /join opens the business search; the invite link is one step away.
    await screen.findByRole("heading", { level: 1, name: "Search for a business" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "I have an invite link" }));
    await screen.findByRole("heading", { level: 1, name: "Join a business" });
    await user.type(
      screen.getByRole("textbox", { name: /^Invite link or code/ }),
      `https://work.example.test/join?registration_token=${TEST_INVITE_TOKEN}`,
    );
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Your details" });
    expect(bodyOf("POST /api/v1/registration_links/resolve")).toEqual({ registration_token: TEST_INVITE_TOKEN });
    expect(screen.queryByText("Not read by the UI")).toBeNull(); // the undocumented business name is never shown

    await user.type(screen.getByRole("textbox", { name: /^First name/ }), "Salma");
    await user.type(screen.getByRole("textbox", { name: /^Last name/ }), "Synthetic");
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "0101 234 5678");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByRole("heading", { level: 1, name: "Confirm it's you" });
    expect(bodyOf("POST /api/v1/registration_requests")).toEqual({
      registration_token: TEST_INVITE_TOKEN,
      first_name: "Salma",
      last_name: "Synthetic",
      phone_number: "+201012345678",
      channel: "sms",
    });
    // Here the destination is the registrant's own, so the masked hint is shown.
    expect(screen.getByText(/We sent a code to/).textContent).toContain("+20 ••• ••• ••78");

    await user.type(screen.getByRole("textbox", { name: /^Verification code/ }), TEST_OTP_CODE);
    await user.click(screen.getByRole("button", { name: "Verify" }));
    await screen.findByRole("heading", { level: 1, name: "Request sent" });
    expect(backend.signedIn).toBe(false);
  });

  it("says when a link is not valid, on the field", async () => {
    renderApp({ path: "/join" });
    // /join opens the business search; the invite link is one step away.
    await screen.findByRole("heading", { level: 1, name: "Search for a business" });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "I have an invite link" }));
    await screen.findByRole("heading", { level: 1, name: "Join a business" });
    await user.type(screen.getByRole("textbox", { name: /^Invite link or code/ }), "revoked-token");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("This invite isn't valid anymore. Ask your business for a new link.")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /^Invite link or code/ }).getAttribute("aria-invalid")).toBe("true");
  });

  it("opens from the invite link itself and drops the token from the address", async () => {
    const { app } = renderApp({ path: `/join?registration_token=${TEST_INVITE_TOKEN}` });
    await screen.findByRole("heading", { level: 1, name: "Your details" });
    expect(app.router.state.location.search).toEqual({});
  });

  it("explains a business whose registration is switched off", async () => {
    server.use(http.post("*/api/v1/registration_requests", () => otpFailure("unavailable")));
    renderApp({ path: `/join?registration_token=${TEST_INVITE_TOKEN}` });
    await screen.findByRole("heading", { level: 1, name: "Your details" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^First name/ }), "Salma");
    await user.type(screen.getByRole("textbox", { name: /^Last name/ }), "Synthetic");
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "0101 234 5678");
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This isn't available for your business yet.");
  });
});

describe("brand panel and languages", () => {
  it("uses two different lockups, so the pairing check below means something", () => {
    expect(enLockup).not.toBe(arLockup);
  });

  it("pairs the 3 seal with English and the ع seal with Arabic, and mirrors the page", async () => {
    const english = renderApp({ path: "/sign-in", locale: "en" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const aside = screen.getByRole("complementary", { name: "About 3asb" });
    // One logo per view, in the header at the top-start corner; the brand panel holds the artwork and tagline.
    expect(within(screen.getByRole("banner")).getByRole("img", { name: "3asb" }).getAttribute("src")).toBe(enLockup);
    expect(within(aside).queryByRole("img")).toBeNull();
    expect(aside.textContent).toContain("Everything adds up.");
    // The Nuqta tile composition is decoration only.
    expect(aside.querySelectorAll('[aria-hidden="true"] [data-shape]').length).toBeGreaterThan(0);
    for (const mosaic of aside.querySelectorAll("[data-variant]")) expect(mosaic.getAttribute("aria-hidden")).toBe("true");
    expect(document.documentElement.getAttribute("dir")).toBe("ltr");
    english.unmount();

    renderApp({ path: "/sign-in", locale: "ar" });
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    const arabicAside = screen.getByRole("complementary", { name: "عن عصب" });
    expect(within(screen.getByRole("banner")).getByRole("img", { name: "عصب" }).getAttribute("src")).toBe(arLockup);
    expect(within(arabicAside).queryByRole("img")).toBeNull();
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
    // A phone number stays left to right in Arabic (the first screen), as does an email address.
    expect(screen.getByRole("textbox", { name: /^رقم الجوال/ }).getAttribute("dir")).toBe("ltr");
    expect(screen.getByRole("combobox", { name: "رمز الدولة" })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }));
    expect((await screen.findByRole("textbox", { name: /^البريد الإلكتروني/ })).getAttribute("dir")).toBe("ltr");
  });

  it("keeps what was typed when the language changes", async () => {
    renderApp({ path: "/sign-in", locale: "en" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("button", { name: /Change language to/ }));
    await screen.findByRole("heading", { level: 1, name: "تسجيل الدخول إلى عصب" });
    expect((screen.getByRole("textbox", { name: /^رقم الجوال/ }) as HTMLInputElement).value).toBe("010 1234 5678");

    // And on the email step, an address survives the switch back.
    await user.click(screen.getByRole("button", { name: "المتابعة بالبريد الإلكتروني" }));
    await user.type(await screen.findByRole("textbox", { name: /^البريد الإلكتروني/ }), "someone@example.test");
    await user.click(screen.getByRole("button", { name: /غيّر اللغة إلى/ }));
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect((screen.getByRole("textbox", { name: /^Email/ }) as HTMLInputElement).value).toBe("someone@example.test");
  });
});
