import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { resetBackend, server } from "./backend";

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" }); // an unmocked request fails the test
  // jsdom does not implement scrolling; the router's scroll restoration calls it.
  window.scrollTo = () => {};
});
beforeEach(() => {
  resetBackend();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());
