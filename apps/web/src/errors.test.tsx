import { API_ERROR_CODES, ApiError } from "@3asb/core";
import { commonCatalogs } from "@3asb/i18n";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { NetworkError } from "./api/client";
import { shouldRetryRead } from "./api/queryClient";
import { backend, server } from "./test/backend";
import { standardError } from "./test/fixtures";
import { renderApp } from "./test/renderApp";

describe("global error handling", () => {
  it("a failing /me at start shows a full-page error with the reference, and retry recovers", async () => {
    backend.signedIn = true;
    let failures = 3; // the first try and both automatic read retries
    server.use(
      http.get("*/api/v1/me", () => {
        if (failures-- > 0) return HttpResponse.json(standardError("internal_error", "req-boot"), { status: 500 });
        return undefined;
      }),
    );
    renderApp({ path: "/app/" });
    const heading = await screen.findByRole("heading", { level: 1, name: "We couldn't load this" }, { timeout: 8000 });
    const region = heading.closest("section")!;
    expect(region.textContent).toContain(commonCatalogs.en.errors.internal_error);
    expect(within(region).getByText("req-boot")).toBeTruthy();
    expect(region.textContent).not.toContain("server text"); // the UI's words, not the server's
    expect(screen.getByRole("button", { name: "Change language to العربية" })).toBeTruthy();

    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { level: 1, name: "Welcome, Mona" });
  }, 15_000);

  it("a 403 or 404 is explained without a retry button, because retrying cannot help", async () => {
    backend.signedIn = true;
    server.use(http.get("*/api/v1/me", () => HttpResponse.json(standardError("forbidden", "req-403"), { status: 403 })));
    renderApp({ path: "/app/" });
    await screen.findByRole("heading", { level: 1, name: "We couldn't load this" });
    expect(screen.getByText(commonCatalogs.en.errors.forbidden)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Go to home" })).toBeTruthy();
  });

  it("the error icon always comes with a word (never colour alone)", async () => {
    server.use(http.get("*/api/v1/me", () => HttpResponse.json(standardError("not_found"), { status: 404 })));
    renderApp({ path: "/app/" });
    const heading = await screen.findByRole("heading", { level: 1, name: "We couldn't load this" });
    expect(heading.querySelector('[aria-hidden="true"] svg')).toBeTruthy();
  });

  it("there is a translated message for every error code in both languages", () => {
    for (const code of API_ERROR_CODES) {
      expect(commonCatalogs.en.errors[code]).toBeTruthy();
      expect(commonCatalogs.ar.errors[code]).toBeTruthy();
    }
  });
});

describe("read retry policy (architecture §5.3)", () => {
  const error = (status: number, code: ApiError["code"]) => new ApiError({ status, code, message: "", contract: "standard" });

  it("retries network errors and 5xx up to twice", () => {
    expect(shouldRetryRead(0, new NetworkError(null))).toBe(true);
    expect(shouldRetryRead(1, error(503, "internal_error"))).toBe(true);
    expect(shouldRetryRead(2, error(500, "internal_error"))).toBe(false);
  });

  it.each([
    [401, "unauthenticated"],
    [403, "forbidden"],
    [404, "not_found"],
    [409, "conflict"],
    [422, "validation_failed"],
    [429, "rate_limited"],
  ] as const)("never retries %i %s", (status, code) => {
    expect(shouldRetryRead(0, error(status, code))).toBe(false);
  });
});
