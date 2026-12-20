import { isApiError, type ApiNextStep } from "@3asb/core";

/**
 * What Work Pulse says about the account behind a PROVEN email address (a valid
 * email code, or a verified Google ID token) when it signs no one in
 * (authentication_modernization.md §5, §7): 422 business_rule_violation with one
 * detail `auth.<outcome>` and its `next_steps`. These come only after the proof,
 * so showing them reveals nothing to someone who does not control the address.
 */
export type AccountOutcomeKind = "no_account" | "account_inactive" | "account_pending_activation" | "account_unavailable";

const KINDS: ReadonlySet<string> = new Set<AccountOutcomeKind>([
  "no_account",
  "account_inactive",
  "account_pending_activation",
  "account_unavailable",
]);

export interface AccountOutcome {
  kind: AccountOutcomeKind;
  nextSteps: readonly ApiNextStep[];
}

/** The outcome an error carries, or null when it is not an account outcome. */
export function accountOutcome(error: unknown): AccountOutcome | null {
  if (!isApiError(error) || error.status !== 422) return null;
  for (const detail of error.details) {
    const kind = detail.code?.startsWith("auth.") ? detail.code.slice("auth.".length) : null;
    if (kind && KINDS.has(kind)) return { kind: kind as AccountOutcomeKind, nextSteps: detail.nextSteps ?? [] };
  }
  return null;
}

/**
 * Whether Work Pulse offers `action` as available. Only an explicit
 * `available: true` counts: a missing step or flag is never read as "yes", so the
 * screen cannot offer something the server did not.
 */
export function stepAvailable(outcome: AccountOutcome, action: string): boolean {
  return outcome.nextSteps.some((step) => step.action === action && step.available === true);
}
