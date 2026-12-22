/**
 * Continue with Google by redirect (FD-38), against the fake Work Pulse (test/backend.ts).
 * MOCKED ONLY: the page never leaves for Google (the navigation is captured), and
 * Google's answer is simulated by loading /sign-in with the fragment Google would
 * send. No real ID token is verified; real Google and real Work Pulse are not exercised.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { csrf } from "./api/client";
import { meQueryKey } from "./api/session";
import { resetGoogleAvailability } from "./auth/GoogleSignIn";
import { clearGoogleRedirectState, GOOGLE_AUTH_ENDPOINT, setGoogleNavigation } from "./auth/google/redirect";
import { backend, server } from "./test/backend";
import { standardError, standardSuccess, TEST_GOOGLE_ID_TOKEN } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

const CLIENT_ID = "test-web-client.apps.googleusercontent.com";
const NONCE_ROUTE = "POST /api/v1/auth/google/nonce";
const SESSION_ROUTE = "POST /api/v1/auth/google/session";
const STORE_KEY = "3asb.google-sign-in";
/** Google Identity Services: sign-in must never load it. */
const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

const googleRequests = () => backend.log.filter((entry) => entry.includes("/auth/google/"));
const sessionBodies = () => backend.bodies.filter((entry) => entry.route === SESSION_ROUTE).map((entry) => entry.body);
const emailCodeRequests = () => backend.log.filter((entry) => entry.includes("/auth/email_otp"));

/** Every page navigation to Google, in order (the page stays here in tests). */
let visits: URL[] = [];

beforeEach(() => {
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", CLIENT_ID);
  resetGoogleAvailability();
  clearGoogleRedirectState();
  visits = [];
  setGoogleNavigation((url) => void visits.push(new URL(url)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  setGoogleNavigation(null);
  clearGoogleRedirectState();
});

async function openSignIn(locale: "en" | "ar" = "en", path = "/sign-in", strict = false) {
  const view = renderApp({ path, locale, strict });
  await screen.findByRole("heading", { level: 1, name: locale === "en" ? "Sign in to 3asb" : /عصب/ });
  return view;
}

/** One press on 3asb's Continue with Google, until the page leaves for Google. */
async function pressGoogle(user = userEvent.setup(), name = "Continue with Google") {
  const before = visits.length;
  await user.click(screen.getByRole("button", { name }));
  await waitFor(() => expect(visits.length).toBe(before + 1));
  return visits.at(-1)!;
}

/**
 * Google sends the browser back to /sign-in: the old page is gone, and a new one loads
 * with Google's answer in the fragment (by default, a token for the state it was given).
 */
async function returnFromGoogle(
  left: { unmount: () => void },
  visit: URL,
  answer: Record<string, string> = { id_token: TEST_GOOGLE_ID_TOKEN },
  options: { locale?: "en" | "ar"; strict?: boolean } = {},
) {
  left.unmount();
  const fragment = new URLSearchParams({ ...answer, state: answer["state"] ?? visit.searchParams.get("state") ?? "" });
  return renderApp({ path: `/sign-in#${fragment.toString()}`, locale: options.locale ?? "en", strict: options.strict ?? false });
}

/** Press, go to Google, come back with a token: the whole round trip. */
async function signInWithGoogleRoundTrip(path = "/sign-in", answer?: Record<string, string>) {
  const view = await openSignIn("en", path);
  const visit = await pressGoogle();
  return { visit, ...(await returnFromGoogle(view, visit, answer)) };
}

describe("Continue with Google: availability", () => {
  it("does not exist when the build has no Google client ID", async () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
    await openSignIn();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
  });

  it("does not exist when the client ID is malformed", async () => {
    vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "not a client id");
    await openSignIn();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
  });

  it("asks nothing of Google or Work Pulse on page load, and loads no Google script", async () => {
    await openSignIn();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(googleRequests()).toEqual([]);
    expect(visits).toEqual([]);
    expect(document.querySelector(`script[src^="${GIS_SCRIPT_URL}"]`)).toBeNull();
  });

  it("says Google sign-in is unavailable when Work Pulse answers 404, and stops offering it", async () => {
    backend.googleEnabled = false;
    await openSignIn();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    await screen.findByText("Google sign-in isn't available. Continue with email.");
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(visits).toEqual([]);

    // Opening the email step and coming back does not offer it again on this page.
    await user.click(screen.getByRole("button", { name: "Continue with email" }));
    await screen.findByRole("textbox", { name: /^Email/ });
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Continue with mobile number" }));
    await screen.findByText("Google sign-in isn't available. Continue with email.");
    expect(googleRequests()).toEqual([NONCE_ROUTE]);
  });
});

describe("Continue with Google: one press opens Google's account chooser", () => {
  it("fetches a fresh nonce and leaves for Google's chooser with it: no in-between screen, no second button", async () => {
    await openSignIn();
    const visit = await pressGoogle();

    expect(backend.log.slice(-2)).toEqual(["GET /api/v1/auth/csrf", NONCE_ROUTE]);
    expect(backend.bodies.find((entry) => entry.route === NONCE_ROUTE)?.body).toEqual({ purpose: "sign_in" });
    expect(`${visit.origin}${visit.pathname}`).toBe(GOOGLE_AUTH_ENDPOINT);
    expect(Object.fromEntries(visit.searchParams)).toEqual({
      client_id: CLIENT_ID,
      redirect_uri: `${window.location.origin}/sign-in`,
      response_type: "id_token",
      scope: "openid email profile",
      nonce: "synthetic-nonce-1",
      state: expect.stringMatching(/^[0-9a-f]{32}$/),
      prompt: "select_account",
      hl: "en",
    });

    // The same button says what is happening; nothing else appears.
    expect(screen.getByRole("button", { name: "Opening Google…" })).toBeTruthy();
    expect(screen.queryByText(/Choose your Google account/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /Google/ })).toHaveLength(1);
    expect(document.querySelector(`script[src^="${GIS_SCRIPT_URL}"]`)).toBeNull();
    expect(screen.getByRole("textbox", { name: /^Mobile number/ })).toBeTruthy(); // still the same screen

    // Only the state, the nonce and its expiry cross the round trip, in this tab's session storage.
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "null") as Record<string, unknown>;
    expect(Object.keys(saved).sort()).toEqual(["expiresAt", "nonce", "state"]);
    expect(saved).toMatchObject({ nonce: "synthetic-nonce-1", state: visit.searchParams.get("state") });
  });

  it("signs in through the cookie session when Google comes back with a token", async () => {
    const { app, tab } = await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });

    // csrf → session → csrf (rotated) → /me, as the password sign-in does.
    expect(backend.log.slice(-4)).toEqual(["GET /api/v1/auth/csrf", SESSION_ROUTE, "GET /api/v1/auth/csrf", "GET /api/v1/me"]);
    expect(sessionBodies()).toEqual([{ id_token: TEST_GOOGLE_ID_TOKEN, nonce: "synthetic-nonce-1" }]);
    expect(backend.log).not.toContain("POST /api/v1/auth/google/tokens");
    expect(emailCodeRequests()).toEqual([]);
    expect(csrf.current()).toBe("T1");
    expect(app.queryClient.getQueryData(meQueryKey)).toMatchObject({ user: { id: 101 } });
    expect(tab.posted).toEqual([{ type: "signed-in" }]);
    expect(app.router.state.location.pathname).toBe("/");
    expect(app.router.state.location.hash).toBe("");
    expect(window.sessionStorage.getItem(STORE_KEY)).toBeNull();
  });

  it("leaves the phone realm: a Google sign-in is a different session (phone_otp_sign_in.md §8.11)", async () => {
    window.localStorage.setItem("3asb.authRealm", "api_cookie"); // a previous phone sign-in
    await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(window.localStorage.getItem("3asb.authRealm")).toBeNull();
    expect(csrf.current()).toBe("T1");
  });

  it("takes the token out of the address at once, while Work Pulse is checking it", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post("*/api/v1/auth/google/session", async () => {
        await gate;
        return HttpResponse.json(standardError("unauthenticated", "req-401"), { status: 401 });
      }),
    );
    const { app } = await signInWithGoogleRoundTrip();
    await screen.findByRole("button", { name: "Signing in with Google…" });
    await waitFor(() => expect(app.router.state.location.hash).toBe(""));
    expect(app.router.state.location.href).not.toContain(TEST_GOOGLE_ID_TOKEN);
    release();
    await screen.findByRole("alert");
  });

  it("returns to the page the visitor first asked for", async () => {
    const { app } = await signInWithGoogleRoundTrip("/branches");
    await screen.findByRole("heading", { level: 1, name: "Branches" });
    expect(app.router.state.location.pathname).toBe("/branches");
  });

  it("keeps no credential in the query cache or in storage", async () => {
    const { app } = await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    const cached = JSON.stringify([
      app.queryClient.getMutationCache().getAll().map((mutation) => mutation.state),
      app.queryClient.getQueryCache().getAll().map((query) => query.state.data),
    ]);
    expect(cached).not.toContain(TEST_GOOGLE_ID_TOKEN);
    expect(cached).not.toContain("synthetic-nonce");
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(TEST_GOOGLE_ID_TOKEN);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(TEST_GOOGLE_ID_TOKEN);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain("synthetic-nonce");
  });

  it("works in Arabic: Google's chooser is asked for in Arabic", async () => {
    await openSignIn("ar");
    const visit = await pressGoogle(userEvent.setup(), "المتابعة باستخدام Google");
    expect(visit.searchParams.get("hl")).toBe("ar");
    expect(screen.getByRole("button", { name: "جارٍ فتح Google…" })).toBeTruthy();
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
  });

  it("starts from the email step the same way, with no one-time code", async () => {
    const view = await openSignIn("en", "/sign-in?step=email");
    await screen.findByRole("textbox", { name: /^Email/ });
    const visit = await pressGoogle();
    await returnFromGoogle(view, visit);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(emailCodeRequests()).toEqual([]);
  });
});

describe("Continue with Google: one attempt at a time", () => {
  it("requests one nonce however fast the button is pressed", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post("*/api/v1/auth/google/nonce", async () => {
        backend.log.push(NONCE_ROUTE);
        await gate;
        return HttpResponse.json(
          standardSuccess({ nonce: "slow-nonce", purpose: "sign_in", expires_at: new Date(Date.now() + 600_000).toISOString() }),
          { status: 201 },
        );
      }),
    );
    await openSignIn();
    const user = userEvent.setup();
    const button = screen.getByRole("button", { name: "Continue with Google" });
    await user.click(button);
    await user.click(button);
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(button); // busy, not disabled: focus stays
    release();
    await waitFor(() => expect(visits).toHaveLength(1));
    expect(googleRequests()).toEqual([NONCE_ROUTE]);
  });

  it("sends Google's token once under StrictMode's double mount", async () => {
    const view = await openSignIn("en", "/sign-in", true);
    const visit = await pressGoogle();
    await returnFromGoogle(view, visit, undefined, { strict: true });
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(sessionBodies()).toHaveLength(1);
  });

  it("never uses the same answer twice: loading Google's return again sends nothing", async () => {
    const first = await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    backend.signedIn = false;
    first.unmount();
    resetGoogleAvailability(); // a new page load: only session storage survives
    const fragment = new URLSearchParams({ id_token: TEST_GOOGLE_ID_TOKEN, state: first.visit.searchParams.get("state") ?? "" });
    renderApp({ path: `/sign-in#${fragment.toString()}` });
    expect((await screen.findByRole("alert")).textContent).toContain("We couldn't confirm your Google sign-in.");
    expect(sessionBodies()).toHaveLength(1);
  });

  it("comes back unchanged when Google's chooser is closed (access_denied), and the next press uses a new nonce", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    const { app } = await returnFromGoogle(view, visit, { error: "access_denied" });
    const button = await screen.findByRole("button", { name: "Continue with Google" });
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sessionBodies()).toEqual([]);
    await waitFor(() => expect(app.router.state.location.hash).toBe(""));

    const again = await pressGoogle();
    expect(again.searchParams.get("nonce")).toBe("synthetic-nonce-2");
    expect(again.searchParams.get("state")).not.toBe(visit.searchParams.get("state"));
  });

  it("keeps the redirect when Google's chooser is closed", async () => {
    const view = await openSignIn("en", "/branches");
    const visit = await pressGoogle();
    const { app } = await returnFromGoogle(view, visit, { error: "access_denied" });
    await screen.findByRole("button", { name: "Continue with Google" });
    await waitFor(() => expect(app.router.state.location.search).toEqual({ redirect: "/branches" }));
  });

  it("is ready again when the browser's Back button restores the page from its cache", async () => {
    await openSignIn();
    await pressGoogle();
    expect(screen.getByRole("button", { name: "Opening Google…" })).toBeTruthy();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    expect(await screen.findByRole("button", { name: "Continue with Google" })).toBeTruthy();
  });

  it("says so and sends nothing when the nonce ran out while the person was at Google", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, unknown>;
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify({ ...saved, expiresAt: Date.now() - 1 }));
    await returnFromGoogle(view, visit);
    expect(await screen.findByText("That took a while, so we stopped. Choose Continue with Google to start again.")).toBeTruthy();
    expect(sessionBodies()).toEqual([]);
  });
});

describe("Continue with Google: refusals and failures", () => {
  async function failWith(expected: string) {
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(expected);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    return alert;
  }

  it("refuses an answer this tab did not ask for (state mismatch), sending nothing", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    await returnFromGoogle(view, visit, { id_token: TEST_GOOGLE_ID_TOKEN, state: "0".repeat(32) });
    const alert = await failWith("We couldn't confirm your Google sign-in.");
    expect(alert.textContent).not.toContain("Reference");
    expect(sessionBodies()).toEqual([]);
  });

  it("refuses an answer with no sign-in started in this tab, sending nothing", async () => {
    const fragment = new URLSearchParams({ id_token: TEST_GOOGLE_ID_TOKEN, state: "a".repeat(32) });
    renderApp({ path: `/sign-in#${fragment.toString()}` });
    await failWith("We couldn't confirm your Google sign-in.");
    expect(sessionBodies()).toEqual([]);
  });

  it("sends the nonce this attempt was given, and Work Pulse's 401 for a different nonce signs no one in", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    // The nonce Google was asked to sign is the one Work Pulse issued for this attempt.
    expect(visit.searchParams.get("nonce")).toBe([...backend.googleNonces.keys()].at(-1));
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, unknown>;
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify({ ...saved, nonce: "nonce-never-issued" }));
    await returnFromGoogle(view, visit);
    const alert = await failWith("We couldn't confirm your Google sign-in.");
    expect(alert.textContent).not.toContain("Reference");
    expect(sessionBodies()).toEqual([{ id_token: TEST_GOOGLE_ID_TOKEN, nonce: "nonce-never-issued" }]);
    expect(backend.signedIn).toBe(false);
  });

  it("sends nothing when the saved round trip has no nonce", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, unknown>;
    delete saved["nonce"];
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(saved));
    await returnFromGoogle(view, visit);
    await failWith("We couldn't confirm your Google sign-in.");
    expect(sessionBodies()).toEqual([]);
  });

  it("shows the generic failure when Work Pulse no longer accepts the nonce (used on the server)", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    const issued = backend.googleNonces.get(visit.searchParams.get("nonce") ?? "");
    expect(issued).toBeDefined();
    issued!.used = true; // Work Pulse answers the same opaque 401 for a spent or expired nonce
    await returnFromGoogle(view, visit);
    await failWith("We couldn't confirm your Google sign-in.");
    expect(sessionBodies()).toHaveLength(1);
    expect(backend.signedIn).toBe(false);
  });

  it("treats a Google error other than a closed chooser as a failed sign-in", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    await returnFromGoogle(view, visit, { error: "server_error" });
    await failWith("We couldn't confirm your Google sign-in.");
    expect(sessionBodies()).toEqual([]);
  });

  it("does not leave for Google when this browser refuses session storage", async () => {
    await openSignIn();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with Google" }));
    await failWith("We couldn't confirm your Google sign-in.");
    expect(visits).toEqual([]);
  });

  it("shows one generic message for Work Pulse's opaque 401, without the server's text or a reference, and retries with a new nonce", async () => {
    const { unmount } = await signInWithGoogleRoundTrip("/sign-in", { id_token: "not-a-valid-token" });
    const alert = await failWith("We couldn't confirm your Google sign-in.");
    expect(alert.textContent).not.toContain("Invalid credentials");
    expect(alert.textContent).not.toContain("Reference");
    expect(backend.signedIn).toBe(false);

    const again = await pressGoogle();
    expect(again.searchParams.get("nonce")).toBe("synthetic-nonce-2");
    await returnFromGoogle({ unmount }, again);
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
  });

  it("reports that Google can't be reached (503) and points to the other sign-in", async () => {
    server.use(
      http.post("*/api/v1/auth/google/session", () =>
        HttpResponse.json(standardError("service_unavailable", "req-503", [{ code: "google.unavailable" }]), {
          status: 503,
          headers: { "Retry-After": "30" },
        }),
      ),
    );
    await signInWithGoogleRoundTrip();
    const alert = await failWith("Google sign-in isn't working right now. Continue with email");
    expect(alert.textContent).toContain("req-503");
  });

  it("asks to sign in again after a CSRF refusal (403), and reads a fresh token next time", async () => {
    server.use(http.post("*/api/v1/auth/google/session", () => HttpResponse.json(standardError("forbidden", "req-403"), { status: 403 })));
    await signInWithGoogleRoundTrip();
    await failWith("Your session changed in another tab or window. Sign in again.");
    expect(csrf.current()).toBeNull();
  });

  it("shows the wait from Retry-After when the nonce is rate limited (429), without leaving for Google", async () => {
    server.use(
      http.post("*/api/v1/auth/google/nonce", () =>
        HttpResponse.json(standardError("rate_limited", "req-429"), { status: 429, headers: { "Retry-After": "120" } }),
      ),
    );
    await openSignIn();
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with Google" }));
    await failWith("Too many attempts. Try again in 120 seconds.");
    expect(visits).toEqual([]);
  });

  it("treats a 404 from the session endpoint as Google sign-in being off", async () => {
    const view = await openSignIn();
    const visit = await pressGoogle();
    backend.googleEnabled = false;
    await returnFromGoogle(view, visit);
    await screen.findByText("Google sign-in isn't available. Continue with email.");
  });

  it("shows the server-error message with a reference when the nonce request fails", async () => {
    server.use(http.post("*/api/v1/auth/google/nonce", () => HttpResponse.json(standardError("internal_error", "req-500"), { status: 500 })));
    await openSignIn();
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with Google" }));
    const alert = await failWith("Something went wrong on our side.");
    expect(alert.textContent).toContain("req-500");
    expect(visits).toEqual([]);
  });

  it("treats a nonce response without a nonce as a broken contract", async () => {
    server.use(http.post("*/api/v1/auth/google/nonce", () => HttpResponse.json(standardSuccess({ purpose: "sign_in" }), { status: 201 })));
    await openSignIn();
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with Google" }));
    await failWith("Something went wrong on our side.");
    expect(visits).toEqual([]);
  });

  it("says the network is down when the nonce request cannot be sent", async () => {
    server.use(http.post("*/api/v1/auth/google/nonce", () => HttpResponse.error()));
    await openSignIn();
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with Google" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toBe("");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(visits).toEqual([]);
  });
});

/**
 * What Work Pulse decides after a VALID token (authentication_modernization.md §5–6).
 * The frontend matches and links nothing: the fake backend stands for Work Pulse's
 * decision, and the UI only follows it. No one-time code is asked for on any path.
 */
describe("Continue with Google: account decisions after a valid token", () => {
  it.each(["linked", "auto_link"] as const)("signs in directly, with no one-time code, when Work Pulse says %s", async (decision) => {
    backend.googleAccount = decision;
    await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
    expect(emailCodeRequests()).toEqual([]);
    expect(screen.queryByText("Check your email")).toBeNull();
    // The client sends only the token and nonce: no email, no account hint, nothing to match on.
    expect(sessionBodies()).toEqual([{ id_token: TEST_GOOGLE_ID_TOKEN, nonce: "synthetic-nonce-1" }]);
  });

  it("no account: shows the same next steps as the email path, signs no one in, and Back to sign in returns to the mobile screen", async () => {
    backend.googleAccount = "no_account";
    const { app } = await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: "No 3asb account uses this email" });
    expect(screen.getByText("No employee account uses the email of the Google account you chose.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Join an existing business" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Create a new business" }).closest("li")?.textContent).toContain("Not available yet");
    expect(backend.signedIn).toBe(false);
    expect(app.router.state.location.search).toEqual({ step: "outcome" });
    expect(emailCodeRequests()).toEqual([]);

    await userEvent.setup().click(screen.getByRole("button", { name: "Back to sign in" }));
    await screen.findByRole("textbox", { name: /^Mobile number/ });
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(app.router.state.location.search).toEqual({});
  });

  it.each([
    ["account_inactive", "This account isn't active"],
    ["account_pending_activation", "Activate your account first"],
    ["account_unavailable", "This email can't be used to sign in yet"],
  ] as const)("%s: explains the account's state", async (decision, heading) => {
    backend.googleAccount = decision;
    await signInWithGoogleRoundTrip();
    await screen.findByRole("heading", { level: 1, name: heading });
    expect(backend.signedIn).toBe(false);
  });

  it.each([
    ["email_unverified", "Google hasn't verified the email of this Google account."],
    ["identity_conflict", "This Google account can't be used to sign in to this 3asb account."],
  ] as const)("google.%s: says what happened in words, never the server's text", async (decision, message) => {
    backend.googleAccount = decision;
    await signInWithGoogleRoundTrip();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(message);
    expect(alert.textContent).not.toContain("server text");
    expect(alert.textContent).not.toMatch(/password/i);
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    expect(backend.signedIn).toBe(false);
  });

  it("service unavailable after the token (google.unavailable, 503)", async () => {
    backend.googleAccount = "unavailable";
    await signInWithGoogleRoundTrip();
    expect((await screen.findByRole("alert")).textContent).toContain("Google sign-in isn't working right now.");
  });
});

describe("Continue with Google: where it sits", () => {
  it("sits under Continue with email on the first screen, both secondary, below the mobile number and 'or'", async () => {
    await openSignIn();
    const phone = screen.getByRole("textbox", { name: /^Mobile number/ });
    const or = within(screen.getByRole("main")).getByText("or");
    const email = screen.getByRole("button", { name: "Continue with email" });
    const google = screen.getByRole("button", { name: "Continue with Google" });
    for (const [a, b] of [[phone, or], [or, email], [email, google]] as const) {
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(email.getAttribute("data-variant")).toBe("quiet");
    expect(google.getAttribute("data-variant")).toBe("quiet");
  });

  it("sits under Continue with mobile number on the email step, in the same pattern", async () => {
    await openSignIn();
    await userEvent.setup().click(screen.getByRole("button", { name: "Continue with email" }));
    const field = await screen.findByRole("textbox", { name: /^Email/ });
    const submit = screen.getByRole("button", { name: "Continue" });
    const or = within(screen.getByRole("main")).getByText("or");
    const phone = screen.getByRole("button", { name: "Continue with mobile number" });
    const google = screen.getByRole("button", { name: "Continue with Google" });
    for (const [a, b] of [[field, submit], [submit, or], [or, phone], [phone, google]] as const) {
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(submit.getAttribute("data-variant")).toBe("primary");
    expect(phone.getAttribute("data-variant")).toBe("quiet");
    expect(google.getAttribute("data-variant")).toBe("quiet");
  });
});
