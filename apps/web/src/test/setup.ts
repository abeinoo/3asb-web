import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { resetEmailCodeAvailability, resetPhoneCodeAvailability } from "../screens/SignInScreen";
import { resetBackend, server } from "./backend";

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" }); // an unmocked request fails the test
  // jsdom does not implement scrolling; the router's scroll restoration calls it.
  window.scrollTo = () => {};
});
beforeEach(() => {
  // A developer's apps/web/.env.local must not change what the tests see: no Google client ID
  // unless a test sets one (googleSignIn.test.tsx does).
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
  resetBackend();
  resetEmailCodeAvailability();
  resetPhoneCodeAvailability();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  server.resetHandlers();
});
afterAll(() => server.close());
