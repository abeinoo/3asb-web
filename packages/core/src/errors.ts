import type { StandardErrorCode } from "@3asb/api";

/** Every code an ApiError can carry: exactly the standard contract's `error.code` enum. */
export const API_ERROR_CODES = [
  "bad_request",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "validation_failed",
  "business_rule_violation",
  "rate_limited",
  "internal_error",
  "service_unavailable",
] as const satisfies readonly StandardErrorCode[];

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

// Compile-time proof that the list above is the whole enum, so a new code in a
// re-synced schema fails the typecheck here instead of being silently unhandled.
type MissingCodes = Exclude<StandardErrorCode, ApiErrorCode>;
const allCodesCovered: MissingCodes extends never ? true : MissingCodes = true;
void allCodesCovered;

/** Which response shape the error was read from. */
export type ErrorContract = "standard" | "legacy" | "devise" | "unparsed";

/**
 * One `next_steps` entry of an account outcome (`auth.<outcome>` details). Work
 * Pulse documents these in operation prose, not in the StandardError schema
 * (CG-012), so each is read defensively: an entry without a string `action` is dropped.
 */
export interface ApiNextStep {
  action: string;
  /** Absent when the server does not say; treat absence as not available. */
  available?: boolean;
  requires?: string;
}

export interface ApiErrorDetail {
  field?: string;
  code?: string;
  message?: string;
  nextSteps?: readonly ApiNextStep[];
}

export interface ApiErrorInit {
  status: number;
  code: ApiErrorCode;
  message: string;
  details?: readonly ApiErrorDetail[];
  messages?: readonly string[];
  requestId?: string | null;
  retryAfterSeconds?: number | null;
  contract: ErrorContract;
}

/**
 * One error type over both API contracts and the Devise 401 body.
 *
 * `message` and `messages` are the server's (already localized) text, kept as a
 * fallback. The UI translates `code` and `details[].code` itself (FD-16).
 */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: readonly ApiErrorDetail[];
  readonly messages: readonly string[];
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;
  readonly contract: ErrorContract;

  constructor(init: ApiErrorInit) {
    super(init.message);
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.messages = init.messages ?? [];
    this.requestId = init.requestId ?? null;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
    this.contract = init.contract;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

/**
 * The code for a response that carries no `error.code` (legacy and Devise bodies),
 * taken from the HTTP status as `docs/api/conventions.md` §4 pairs them.
 *
 * Legacy 422 is either a validation or a business-rule failure and the body does
 * not say which; it maps to `validation_failed`, and the server's `errors[]`
 * text is kept in `messages`. A CSRF refusal is a plain 403 by design
 * (`render_csrf_refused`), so it is indistinguishable from `forbidden`.
 */
export function codeForStatus(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return "bad_request";
    case 401:
      return "unauthenticated";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 422:
      return "validation_failed";
    case 429:
      return "rate_limited";
    case 503:
      return "service_unavailable";
    default:
      return status >= 500 ? "internal_error" : "bad_request";
  }
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && (API_ERROR_CODES as readonly string[]).includes(value);
}
