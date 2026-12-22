/**
 * The phone realm header (Work Pulse docs/api/authentication.md §1e). MOCKED
 * ONLY: the fake Work Pulse in test/backend.ts answers; nothing real is called.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backend, server } from "../test/backend";
import { AUTH_REALM_HEADER, PHONE_REALM, authRealm } from "./authRealm";
import { api, call, csrf } from "./client";

const seen: { method: string; path: string; realm: string | null; csrf: string | null }[] = [];
const record = ({ request }: { request: Request }) => {
  seen.push({
    method: request.method,
    path: new URL(request.url).pathname,
    realm: request.headers.get(AUTH_REALM_HEADER),
    csrf: request.headers.get("X-CSRF-Token"),
  });
};

beforeEach(() => {
  seen.length = 0;
  server.events.on("request:start", record);
});
afterEach(() => {
  server.events.removeListener("request:start", record);
  authRealm.leave();
  csrf.clear(); // a phone token held by one test must not reach the next
});

/** A read and a write through the app's client (the write needs the CSRF token first). */
async function readAndWrite() {
  await call(() => api().GET("/api/v1/me"));
  await csrf.ensure();
  await call(() => api().POST("/api/v1/auth/login", { body: { login: "x", password: "y" } }));
}

describe("the phone realm header", () => {
  it("is not sent while no phone sign-in is in use (every existing flow)", async () => {
    await readAndWrite();
    const apiCalls = seen.filter((entry) => entry.path !== "/api/v1/auth/csrf");
    expect(apiCalls.map((entry) => entry.method)).toEqual(["GET", "POST"]);
    expect(seen.every((entry) => entry.realm === null)).toBe(true);
  });

  it("is sent on every request of the client, reads and writes, while the phone realm is set", async () => {
    backend.phoneOtpEnabled = true;
    backend.phoneSignedIn = true; // the phone cookie session the realm stands for
    authRealm.enterPhone();
    await readAndWrite();
    expect(seen.every((entry) => entry.realm === PHONE_REALM)).toBe(true);
    // In the realm the write token is the phone session's (§8.11), never the Rails one.
    expect(seen.map((entry) => entry.path)).not.toContain("/api/v1/auth/csrf");
    expect(seen.map((entry) => entry.path)).toContain("/api/v1/auth/phone_otp/csrf");
    expect(seen.find((entry) => entry.path === "/api/v1/auth/login")?.csrf).toBe(backend.phoneCsrfToken);
  });

  it("survives a browser restart: it is read from storage, not memory", async () => {
    window.localStorage.setItem("3asb.authRealm", PHONE_REALM); // what a previous browser session left
    await call(() => api().GET("/api/v1/me"));
    expect(seen.find((entry) => entry.path === "/api/v1/me")?.realm).toBe(PHONE_REALM);
  });

  it("stops after leave(), and ignores any other stored value", async () => {
    authRealm.enterPhone();
    authRealm.leave();
    window.localStorage.setItem("3asb.authRealm", "something-else");
    await call(() => api().GET("/api/v1/me"));
    expect(seen.find((entry) => entry.path === "/api/v1/me")?.realm).toBeNull();
  });

  it("is still sent for this page when storage is unavailable", async () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage disabled");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage disabled");
    });
    try {
      authRealm.enterPhone();
      await call(() => api().GET("/api/v1/me"));
      expect(seen.find((entry) => entry.path === "/api/v1/me")?.realm).toBe(PHONE_REALM);
    } finally {
      getItem.mockRestore();
      setItem.mockRestore();
    }
  });

  it("is still sent when storage can be read but refuses the write", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    try {
      authRealm.enterPhone();
      await call(() => api().GET("/api/v1/me"));
      expect(seen.find((entry) => entry.path === "/api/v1/me")?.realm).toBe(PHONE_REALM);
    } finally {
      setItem.mockRestore();
    }
  });

  it("is not a credential: it never carries a token or a user", () => {
    authRealm.enterPhone();
    expect(window.localStorage.getItem("3asb.authRealm")).toBe("api_cookie");
  });
});
