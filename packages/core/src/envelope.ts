import type { Pagination } from "@3asb/api";
import { ApiError, codeForStatus, isApiErrorCode, type ApiErrorDetail, type ApiNextStep } from "./errors";

/**
 * The parts of an HTTP response the normalizer needs. Satisfied by the fetch
 * `Response` on web and on React Native, without depending on the DOM types.
 */
export interface ResponseLike {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
}

export interface EnvelopeMeta {
  pagination?: Pagination;
}

export interface ApiSuccess<T> {
  ok: true;
  status: number;
  data: T;
  meta: EnvelopeMeta;
  requestId: string | null;
  contract: "standard" | "legacy" | "empty";
}

export interface ApiFailure {
  ok: false;
  error: ApiError;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/** The `data` field of a success body, whichever contract it uses. */
export type EnvelopeData<Body> = Body extends { data: infer D } ? D : undefined;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function detailArray(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObject).map((item) => {
    const detail: ApiErrorDetail = {};
    if (typeof item["field"] === "string") detail.field = item["field"];
    if (typeof item["code"] === "string") detail.code = item["code"];
    if (typeof item["message"] === "string") detail.message = item["message"];
    // next_steps: prose-documented on the account-outcome operations, not in the schema (CG-012).
    const nextSteps = nextStepArray(item["next_steps"]);
    if (nextSteps.length > 0) detail.nextSteps = nextSteps;
    return detail;
  });
}

function nextStepArray(value: unknown): ApiNextStep[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObject).flatMap((item) => {
    if (typeof item["action"] !== "string") return [];
    const step: ApiNextStep = { action: item["action"] };
    if (typeof item["available"] === "boolean") step.available = item["available"];
    if (typeof item["requires"] === "string") step.requires = item["requires"];
    return [step];
  });
}

/** `Retry-After` in seconds; the HTTP-date form is converted against `now`. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (value === null || value.trim() === "") return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

function requestIdFrom(body: JsonObject | null, response: ResponseLike): string | null {
  const fromBody = body && typeof body["request_id"] === "string" ? body["request_id"] : null;
  return fromBody ?? response.headers.get("x-request-id");
}

function failure(response: ResponseLike, body: unknown): ApiFailure {
  const status = response.status;
  const object = isObject(body) ? body : null;
  const requestId = requestIdFrom(object, response);
  const retryAfterSeconds = parseRetryAfter(response.headers.get("retry-after"));

  // Standard contract: { success: false, error: { code, message, details }, request_id, ... }
  const standard = object && isObject(object["error"]) ? object["error"] : null;
  if (standard && isApiErrorCode(standard["code"])) {
    return {
      ok: false,
      error: new ApiError({
        status,
        code: standard["code"],
        message: typeof standard["message"] === "string" ? standard["message"] : "",
        details: detailArray(standard["details"]),
        messages: stringArray(object?.["errors"]),
        requestId,
        retryAfterSeconds,
        contract: "standard",
      }),
    };
  }

  // Devise failure app (legacy 401): { error: "..." }
  if (object && typeof object["error"] === "string") {
    return {
      ok: false,
      error: new ApiError({
        status,
        code: codeForStatus(status),
        message: object["error"],
        messages: [object["error"]],
        requestId,
        retryAfterSeconds,
        contract: "devise",
      }),
    };
  }

  // Legacy contract: { success: false, message, errors }
  if (object && object["success"] === false) {
    const messages = stringArray(object["errors"]);
    return {
      ok: false,
      error: new ApiError({
        status,
        code: codeForStatus(status),
        message: typeof object["message"] === "string" ? object["message"] : (messages[0] ?? ""),
        messages,
        requestId,
        retryAfterSeconds,
        contract: "legacy",
      }),
    };
  }

  // Anything else (HTML error page, proxy error, empty body, unexpected JSON).
  return {
    ok: false,
    error: new ApiError({
      status,
      code: response.status >= 200 && response.status < 300 ? "internal_error" : codeForStatus(status),
      message: "",
      requestId,
      retryAfterSeconds,
      contract: "unparsed",
    }),
  };
}

/**
 * Turns any /api/v1 response into one result shape (architecture §5.2).
 *
 * `body` is the parsed JSON (or `undefined`/`null` when there was none). Screens
 * never branch on which contract an endpoint uses.
 */
export function normalizeEnvelope<T>(response: ResponseLike, body: unknown): ApiResult<T> {
  const status = response.status;
  const ok = status >= 200 && status < 300;
  if (!ok) return failure(response, body);

  if (body === undefined || body === null || body === "") {
    return { ok: true, status, data: undefined as T, meta: {}, requestId: requestIdFrom(null, response), contract: "empty" };
  }
  if (!isObject(body) || body["success"] !== true || !("data" in body)) {
    // A 2xx that is not a success envelope breaks the contract: fail loudly.
    return failure(response, body);
  }

  const isStandard = "request_id" in body && "meta" in body;
  const rawMeta = isObject(body["meta"]) ? body["meta"] : {};
  const meta: EnvelopeMeta = isObject(rawMeta["pagination"]) ? { pagination: rawMeta["pagination"] as Pagination } : {};
  return {
    ok: true,
    status,
    data: body["data"] as T,
    meta,
    requestId: requestIdFrom(body, response),
    contract: isStandard ? "standard" : "legacy",
  };
}

/** The shape openapi-fetch returns from `client.GET(...)`, `client.POST(...)`, etc. */
export interface FetchResultLike<Body> {
  data?: Body;
  error?: unknown;
  response: ResponseLike;
}

/** Normalizes an openapi-fetch result, keeping the generated type of `data`. */
export function fromFetchResult<Body>(result: FetchResultLike<Body>): ApiResult<EnvelopeData<Body>> {
  const body = result.data !== undefined ? result.data : result.error;
  return normalizeEnvelope<EnvelopeData<Body>>(result.response, body);
}

/** Returns the success, or throws its `ApiError` (for query functions). */
export function unwrap<T>(result: ApiResult<T>): ApiSuccess<T> {
  if (!result.ok) throw result.error;
  return result;
}
