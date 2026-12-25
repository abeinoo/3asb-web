import { defineConfig, devices } from "@playwright/test";

/**
 * The isolated Work Pulse the suite talks to: its own Rails server on the
 * synthetic database work_pulse_3asb_e2e (see e2e/README.md). Port 3000 is
 * refused: on this machine it is the developer's own server, whose database is
 * not synthetic.
 */
const workPulseOrigin = process.env["E2E_WORK_PULSE_ORIGIN"] ?? "http://127.0.0.1:3001";
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(workPulseOrigin) || workPulseOrigin.endsWith(":3000")) {
  throw new Error(`E2E_WORK_PULSE_ORIGIN must be a loopback origin other than port 3000, not ${workPulseOrigin}`);
}
/**
 * Its own Vite server, never one that is already running (such as a preview the owner is using).
 * E2E_VITE_PORT moves it when 5174 is taken; 5173 (the usual developer server) is refused.
 */
const vitePort = Number(process.env["E2E_VITE_PORT"] ?? 5174);
if (!Number.isInteger(vitePort) || vitePort < 1024 || vitePort > 65535 || vitePort === 5173) {
  throw new Error(`E2E_VITE_PORT must be a free port from 1024 to 65535 other than 5173, not ${process.env["E2E_VITE_PORT"]}`);
}

/**
 * End-to-end suite against a REAL local Work Pulse (architecture §8): CSRF and
 * cookie behaviour cannot be proven with mocks.
 *
 * Prerequisites (development only, never production):
 * - Work Pulse running on E2E_WORK_PULSE_ORIGIN (default http://127.0.0.1:3001)
 *   against the separate database of synthetic accounts (see e2e/README.md);
 * - E2E_CREDENTIALS_JSON holding those accounts' logins and passwords.
 * A Vite dev server is started here on its own port and proxies /api to that Rails.
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${vitePort}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    // Signs each shared account in once and saves its cookie session, so the
    // suite stays inside Work Pulse's login rate limit (10 per 5 min per login).
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "e2e", dependencies: ["setup"], testIgnore: [/auth\.setup\.ts/, /phone-sign-in\.spec\.ts/, /business-join\.spec\.ts/] },
    // Phone sign-in needs Work Pulse in its test environment on a disposable database (README
    // "Phone sign-in"), not the shared development E2E server, so it has no setup dependency.
    { name: "phone", testMatch: /phone-sign-in\.spec\.ts/ },
    // Business discovery and join requests: like phone sign-in, Work Pulse in its test environment
    // on a disposable database (README "Business join"), checked there with psql.
    { name: "join", testMatch: /business-join\.spec\.ts/ },
  ],
  webServer: {
    command: "npm run dev",
    url: `http://localhost:${vitePort}/`,
    env: { WORK_PULSE_ORIGIN: workPulseOrigin, VITE_DEV_PORT: String(vitePort) },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
