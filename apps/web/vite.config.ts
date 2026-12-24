import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// (No node:url import: @types/node is not a project dependency.)
const repoRoot = decodeURIComponent(new URL("../..", import.meta.url).pathname);
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
/**
 * Local Work Pulse (development only). Never point this at production.
 * WORK_PULSE_ORIGIN lets the E2E suite use its own isolated Rails server on the
 * synthetic database; it must stay a loopback address.
 */
const railsOrigin = env["WORK_PULSE_ORIGIN"] ?? "http://127.0.0.1:3000";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(railsOrigin)) {
  throw new Error(`WORK_PULSE_ORIGIN must be a local http://127.0.0.1:<port> origin, not ${railsOrigin}`);
}
/** The dev server's port; the E2E suite starts its own on another port, never reusing a running one. */
const devPort = Number(env["VITE_DEV_PORT"] ?? 5173);

export default defineConfig({
  // Served at the root of its own origin, https://3asb.com/ (FD-32); nginx passes /api to Rails.
  base: "/",
  plugins: [react()],
  server: {
    port: devPort,
    strictPort: true,
    // Brand assets (logo, icons) are imported from docs/brand so there is one source.
    fs: { allow: [repoRoot] },
    proxy: {
      // Keep the browser's Host (no changeOrigin): in development Rails' own HTML
      // CSRF check compares a write's Origin with the host it sees (§6.4). Phone
      // sign-in compares Origin with its one configured origin instead (FD-48).
      "/api": { target: railsOrigin, changeOrigin: false },
    },
  },
  preview: { port: 4173, strictPort: true },
  build: { target: ["safari17.2", "chrome120", "firefox121"], sourcemap: false },
});
