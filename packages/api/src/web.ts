// Web-only entry: the cookie + CSRF client, vendored unchanged from Work Pulse.
// Uses DOM APIs (document, fetch credentials). Native will use its own Bearer
// client in a later, separately approved phase; do not import this there.
export { createWorkPulseClient, csrfTokenFromMeta, fetchCsrfToken } from "./web-client";
export type { WorkPulseClientOptions } from "./web-client";
