/**
 * The Google OAuth web client ID, from the build-time VITE_GOOGLE_CLIENT_ID.
 *
 * It must be one of the client IDs Work Pulse accepts (GOOGLE_SIGN_IN_CLIENT_IDS),
 * because Work Pulse checks the token's audience against that list. A client ID is
 * a public identifier, not a secret, and no client secret exists for this flow.
 * Missing or malformed means the Google option is not shown at all.
 */
const CLIENT_ID = /^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$/;

export function googleClientId(): string | null {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  return value && CLIENT_ID.test(value) ? value : null;
}
