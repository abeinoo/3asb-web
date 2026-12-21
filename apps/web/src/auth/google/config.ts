/**
 * The Google OAuth web client ID, from the build-time VITE_GOOGLE_CLIENT_ID.
 *
 * It must be one of the client IDs Work Pulse accepts (GOOGLE_SIGN_IN_CLIENT_IDS),
 * because Work Pulse checks the token's audience against that list. A client ID is
 * a public identifier, not a secret, and no client secret exists for this flow.
 * Missing or malformed means the Google option is not shown at all.
 *
 * Where it comes from (FD-40): `vite build` reads apps/web/.env.production (committed,
 * the production client for https://3asb.com), which overrides the gitignored .env.local
 * (the development client). Each client has its own authorized redirect URIs in Google
 * Cloud, so a bundle built with the wrong one fails at Google with redirect_uri_mismatch.
 */
const CLIENT_ID = /^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$/;

export function googleClientId(): string | null {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  return value && CLIENT_ID.test(value) ? value : null;
}
