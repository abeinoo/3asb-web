import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { csrf } from "./api/client";
import { meQueryKey } from "./api/session";
import { backend, server } from "./test/backend";
import { meContext, standardError, TEST_LOGIN, TEST_PASSWORD, TEST_PHONE_LOGIN } from "./test/fixtures";
import { renderApp } from "./test/renderApp";
import type { SignInSearch } from "./session/redirect";

/**
 * The first sign-in screen is the mobile number, and the email step has no link to the
 * password (removed 2026-12-19). A password with an email address is opened by its
 * address, ?step=password, keeping the rest of the search (the redirect).
 */
async function openPasswordFallback(app: ReturnType<typeof renderApp>["app"]) {
  await act(() => app.router.navigate({ to: "/sign-in", search: (previous: SignInSearch) => ({ ...previous, step: "password" as const }) }));
  await screen.findByRole("button", { name: "Use email instead" });
}

/** The password fallback's email path: "Use email instead" → email → Continue → password → Sign in. */
async function fillAndSubmit(login = TEST_LOGIN, password = TEST_PASSWORD) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Use email instead" }));
  if (login) await user.type(screen.getByRole("textbox", { name: /^Email/ }), login);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  if (!login) return user;
  if (password) await user.type(await screen.findByLabelText(/^Password/), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  return user;
}

describe("sign-in with a mobile number or email address and a password", () => {
  it("sends an unauthenticated visitor to sign-in, then signs in with the CSRF rotation the contract requires", async () => {
    const { app, tab } = renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    expect(app.router.state.location.pathname).toBe("/sign-in");

    await fillAndSubmit();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });

    // csrf (T0) → login with T0 → csrf again (T1) → /me
    expect(backend.log.slice(-4)).toEqual([
      "GET /api/v1/auth/csrf",
      "POST /api/v1/auth/login",
      "GET /api/v1/auth/csrf",
      "GET /api/v1/me",
    ]);
    expect(backend.writeTokens).toEqual(["T0"]);
    expect(csrf.current()).toBe("T1");
    expect(app.queryClient.getQueryData(meQueryKey)).toMatchObject({ user: { id: 101 } });
    expect(tab.posted).toEqual([{ type: "signed-in" }]);
  });

  it("returns to the page the visitor first asked for", async () => {
    const { app } = renderApp({ path: "/branches" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(app.router.state.location.search).toEqual({ redirect: "/branches" });
    await openPasswordFallback(app);
    expect(app.router.state.location.search).toEqual({ redirect: "/branches", step: "password" }); // the redirect is kept
    await fillAndSubmit();
    await screen.findByRole("heading", { level: 1, name: "Branches" });
    expect(app.router.state.location.pathname).toBe("/branches");
  });

  it("ignores a redirect that would leave the app", async () => {
    const { app } = renderApp({ path: "/sign-in?redirect=%2F%2Fevil.example%2Fx" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(app.router.state.location.pathname).toBe("/");
  });

  it("shows one generic message for wrong credentials, as an alert, without a reference", async () => {
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit(TEST_LOGIN, "wrong-password");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The sign-in details are incorrect, or the account isn't active.");
    expect(alert.textContent).not.toContain("Invalid login"); // never the server's text
    expect(alert.textContent).not.toContain("Reference");
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to 3asb" })).toBeTruthy();
  });

  it("checks required fields before sending anything", async () => {
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    const before = backend.log.length;
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter your mobile number.")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 12");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/This number looks too short/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Use email instead" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter your email.")).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: /^Email/ }), TEST_LOGIN);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your password.")).toBeTruthy();
    expect(backend.log.slice(before)).toEqual([]);
  });

  it("asks for the password when this server offers no phone code, the same way for every number (no enumeration)", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const before = backend.log.length;
    const user = userEvent.setup();
    // Continue first asks for a sign-in code (Work Pulse phone sign-in). This server does not
    // offer it (404, as every real server today), so any well-formed number reaches the same
    // password step, account or not: the one request carries only the number and is answered
    // the same way whatever it is.
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "011 9999 0000");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByLabelText(/^Password/)).toBeTruthy();
    expect(screen.getByText("+201199990000").getAttribute("dir")).toBe("ltr");
    expect(backend.log.slice(before)).toEqual(["POST /api/v1/auth/phone_otp"]);
    // "New to 3asb?" is not offered because of the number: it lives on the first step, for everyone.
    expect(screen.queryByRole("link", { name: "Get started" })).toBeNull();

    await user.type(screen.getByLabelText(/^Password/), "anything-at-all");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toContain("The sign-in details are incorrect, or the account isn't active.");
  });

  it("signs in with a mobile number: country code added, trunk zero and spacing dropped, Arabic digits accepted", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "٠١٠ ١٢٣٤ ٥٦٧٨");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.type(await screen.findByLabelText(/^Password/), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(backend.bodies.find((entry) => entry.route === "POST /api/v1/auth/login")?.body).toEqual({
      login: TEST_PHONE_LOGIN,
      password: TEST_PASSWORD,
    });
  });

  it("uses the chosen country code, and sends an international number as typed", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Country code" }), "SA");
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "055 123 4567");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("+966551234567")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Change +966551234567" }));
    const field = await screen.findByRole("textbox", { name: /^Mobile number/ });
    expect((field as HTMLInputElement).value).toBe("055 123 4567"); // kept for correction
    await user.clear(field);
    await user.type(field, "+20 101 234 5678");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("+201012345678")).toBeTruthy();
  });

  it("shows and hides the password without losing it", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    const password = (await screen.findByLabelText(/^Password/)) as HTMLInputElement;
    await user.type(password, "secret-value");
    expect(password.type).toBe("password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle.textContent).toBe("Show");
    await user.click(toggle);
    expect(password.type).toBe("text");
    expect(screen.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed")).toBe("true");
    expect(password.value).toBe("secret-value");
  });

  it("explains password recovery honestly: the API has none", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByLabelText(/^Password/);
    const requestsBefore = backend.log.length;

    await user.click(screen.getByRole("button", { name: "Forgot password?" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "Forgot your password?" });
    expect(document.activeElement).toBe(heading);
    // Said plainly as unavailable: no code field, no send button, no request.
    expect(screen.getByText("Not available yet")).toBeTruthy();
    expect(screen.getByText("Resetting a password with a code isn't available in 3asb yet.")).toBeTruthy();
    expect(screen.getByText(/Ask your business owner or an administrator to reset it for you/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /code/i })).toBeNull();
    expect(backend.log.length).toBe(requestsBefore);

    // Back to the password step, with the number kept.
    await user.click(screen.getByRole("button", { name: "Back to password" }));
    await screen.findByLabelText(/^Password/);
    expect(screen.getByText("+201012345678")).toBeTruthy();
  });

  it("moves focus to the step heading when the step changes", async () => {
    renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const heading = screen.getByRole("heading", { level: 1, name: "Sign in to 3asb" });
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /^Mobile number/ }), "010 1234 5678");
    await user.keyboard("{Enter}");
    await screen.findByLabelText(/^Password/);
    expect(document.activeElement).toBe(heading);
  });

  it("explains a rate limit with the wait the server gives", async () => {
    server.use(
      http.post("*/api/v1/auth/login", () =>
        HttpResponse.json(standardError("rate_limited", "req-429"), { status: 429, headers: { "Retry-After": "30" } }),
      ),
    );
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Too many attempts. Try again in 30 seconds.");
    expect(alert.textContent).toContain("req-429");
  });

  it("treats a 403 on login as a stale session token and says so", async () => {
    server.use(http.post("*/api/v1/auth/login", () => HttpResponse.json({ success: false, message: "x", errors: [] }, { status: 403 })));
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("Your session changed in another tab or window.");
  });

  it("says when the server cannot be reached", async () => {
    server.use(http.get("*/api/v1/auth/csrf", () => HttpResponse.error()));
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toContain("You're offline, or the server can't be reached.");
  });

  it("shows the request reference for a server error", async () => {
    server.use(http.post("*/api/v1/auth/login", () => HttpResponse.json(standardError("internal_error", "req-500"), { status: 500 })));
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    await openPasswordFallback(app);
    await fillAndSubmit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Something went wrong on our side.");
    expect(within(alert).getByText("req-500").getAttribute("dir")).toBe("ltr");
  });

  it.each([
    {
      locale: "en" as const,
      heading: "Sign in to 3asb",
      label: "Business Operations Platform",
      features: ["Attendance & Shifts", "Inventory & Stock", "Reports & Insights"],
      featuresName: "What 3asb covers",
      withPhone: "Continue with mobile number",
      usePassword: "Use password instead",
      emailSubmit: "Continue with email",
    },
    {
      locale: "ar" as const,
      heading: "تسجيل الدخول إلى عصب",
      label: "منصة إدارة عمليات الأعمال",
      features: ["الحضور والورديات", "المخزون والبضائع", "التقارير والمؤشرات"],
      featuresName: "ما يغطيه عصب",
      withPhone: "المتابعة برقم الجوال",
      usePassword: "استخدم كلمة المرور بدلًا من ذلك",
      emailSubmit: "المتابعة بالبريد الإلكتروني",
    },
  ])("shows the platform label, the brand features and a two-way switch in $locale, sending nothing", async (copy) => {
    renderApp({ path: "/sign-in", locale: copy.locale });
    await screen.findByRole("heading", { level: 1, name: copy.heading });
    const before = backend.log.length;

    expect(screen.getByText(copy.label)).toBeTruthy();
    const brand = screen.getByRole("complementary");
    const features = within(brand).getByRole("list", { name: copy.featuresName });
    expect(within(features).getAllByRole("listitem").map((item) => item.textContent)).toEqual(copy.features);
    // Decorative artwork and icons stay out of the accessibility tree.
    expect(within(features).queryAllByRole("img")).toEqual([]);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: copy.emailSubmit }));
    await screen.findByRole("textbox", { name: /^(Email|البريد الإلكتروني)/ });
    expect(screen.queryByRole("textbox", { name: /Mobile number|رقم الجوال/ })).toBeNull();
    expect(screen.queryByRole("button", { name: copy.usePassword })).toBeNull(); // no password link on the email step
    await user.click(screen.getByRole("button", { name: copy.withPhone }));
    expect(screen.getByRole("textbox", { name: /Mobile number|رقم الجوال/ })).toBeTruthy();
    expect(backend.log.slice(before)).toEqual([]); // switching the way in asks the API nothing
  });

  it("sends a signed-in user away from the sign-in page", async () => {
    backend.signedIn = true;
    const { app } = renderApp({ path: "/sign-in" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(app.router.state.location.pathname).toBe("/");
  });
});

describe("sign-out", () => {
  async function signedInApp() {
    backend.signedIn = true;
    const rendered = renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    return rendered;
  }

  it("ends the session with the current CSRF token, clears state and tells other tabs", async () => {
    const { app, tab } = await signedInApp();
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Sign out" })[0]!);
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });

    expect(backend.log).toContain("DELETE /api/v1/auth/logout");
    expect(backend.writeTokens).toEqual(["T0"]);
    expect(backend.signedIn).toBe(false);
    expect(csrf.current()).toBeNull();
    expect(app.queryClient.getQueryData(meQueryKey)).toBeUndefined();
    expect(tab.posted).toContainEqual({ type: "signed-out" });
    expect(screen.getByText("You've signed out.").closest('[role="status"]')).toBeTruthy();
  });

  it("on a 403 keeps the user signed in, says so, re-reads the token, and the next attempt works", async () => {
    await signedInApp();
    let refusals = 1;
    server.use(
      http.delete("*/api/v1/auth/logout", () => {
        if (refusals-- > 0) return HttpResponse.json({ success: false, message: "x", errors: [] }, { status: 403 });
        return undefined; // fall through to the default handler
      }),
    );
    const user = userEvent.setup();
    await user.click(screen.getAllByRole("button", { name: "Sign out" })[0]!);
    expect((await screen.findByRole("alert")).textContent).toContain("We couldn't sign you out.");
    expect(screen.getByRole("heading", { level: 1, name: "Welcome, Mona" })).toBeTruthy();

    await user.click(screen.getAllByRole("button", { name: "Sign out" })[0]!);
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
  });

  it("treats a 401 from logout as already signed out", async () => {
    await signedInApp();
    backend.signedIn = false; // the session ended on the server meanwhile
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Sign out" })[0]!);
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
  });
});

describe("session lifecycle", () => {
  it("a 401 on any later request ends the session and offers to come back", async () => {
    backend.signedIn = true;
    const { app } = renderApp({ path: "/payroll" });
    await screen.findByRole("heading", { level: 1, name: "Payroll" });

    backend.signedIn = false;
    await app.queryClient.refetchQueries({ queryKey: meQueryKey }).catch(() => undefined);

    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(app.router.state.location.search).toEqual({ reason: "expired", redirect: "/payroll" });
    expect(screen.getByText(/Your session has ended\./).closest('[role="status"]')).toBeTruthy();
    expect(app.queryClient.getQueryData(meQueryKey)).toBeUndefined();
  });

  it("follows a sign-out in another tab", async () => {
    backend.signedIn = true;
    const { app, tab } = renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    backend.signedIn = false;
    tab.receive({ type: "signed-out" });
    await screen.findByRole("heading", { level: 1, name: "Sign in to 3asb" });
    expect(app.router.state.location.search).toEqual({ reason: "signed-out-elsewhere" });
  });

  it("after a sign-in in another tab, drops the stale token and reloads the user", async () => {
    backend.signedIn = true;
    const { tab } = renderApp({ path: "/" });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    await csrf.refresh();
    expect(csrf.current()).toBe("T0");

    const other = meContext();
    backend.me = { ...other, user: { ...other.user, first_name: "Sami", full_name: "Sami Test" } };
    tab.receive({ type: "signed-in" });

    await screen.findByRole("heading", { level: 1, name: "Welcome, Sami" });
    expect(csrf.current()).toBeNull();
  });
});
