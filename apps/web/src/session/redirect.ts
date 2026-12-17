/** Why the sign-in screen is showing, for the notice it displays. */
export const SIGN_IN_REASONS = ["expired", "signed-out", "signed-out-elsewhere"] as const;
export type SignInReason = (typeof SIGN_IN_REASONS)[number];

export interface SignInSearch {
  redirect?: string;
  reason?: SignInReason;
}

/**
 * Only an in-app path may be a post-sign-in destination: it starts with one "/",
 * is not protocol-relative ("//host") and is not the sign-in page itself.
 */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return undefined;
  if (value === "/sign-in" || value.startsWith("/sign-in?")) return undefined;
  return value;
}

export function parseSignInSearch(search: Record<string, unknown>): SignInSearch {
  const result: SignInSearch = {};
  const redirect = safeRedirect(search["redirect"]);
  if (redirect) result.redirect = redirect;
  const reason = search["reason"];
  if (typeof reason === "string" && (SIGN_IN_REASONS as readonly string[]).includes(reason)) {
    result.reason = reason as SignInReason;
  }
  return result;
}
