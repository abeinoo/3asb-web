import { describe, expect, it } from "vitest";
import {
  deviseUnauthenticated,
  legacyForbidden,
  legacyNotFound,
  legacySuccess,
  standardEmptyMeta,
  standardSuccess,
  standardValidation,
} from "./__fixtures__/envelopes";
import { fromFetchResult, normalizeEnvelope, parseRetryAfter, unwrap, type ResponseLike } from "./envelope";
import { API_ERROR_CODES, ApiError, codeForStatus, isApiError } from "./errors";

function response(status: number, headers: Record<string, string> = {}): ResponseLike {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { status, headers: { get: (name) => lower[name.toLowerCase()] ?? null } };
}

describe("normalizeEnvelope: success", () => {
  it("reads a standard success with pagination and request_id", () => {
    const result = unwrap(normalizeEnvelope(response(200), standardSuccess));
    expect(result.contract).toBe("standard");
    expect(result.data).toEqual(standardSuccess.data);
    expect(result.meta.pagination).toEqual(standardSuccess.meta.pagination);
    expect(result.requestId).toBe("5f0c1a2b-standard");
  });

  it("keeps money as the decimal string the API sent", () => {
    const result = unwrap(normalizeEnvelope<typeof standardSuccess.data>(response(200), standardSuccess));
    expect(result.data[0]?.amount).toBe("1500.00");
  });

  it("reads a standard success with empty meta", () => {
    const result = unwrap(normalizeEnvelope(response(201), standardEmptyMeta));
    expect(result.meta).toEqual({});
    expect(result.status).toBe(201);
  });

  it("reads a legacy success, taking request_id from the X-Request-Id header", () => {
    const result = unwrap(normalizeEnvelope(response(200, { "X-Request-Id": "hdr-1" }), legacySuccess));
    expect(result.contract).toBe("legacy");
    expect(result.data).toEqual(legacySuccess.data);
    expect(result.meta).toEqual({});
    expect(result.requestId).toBe("hdr-1");
  });

  it("accepts an empty 204 body", () => {
    const result = unwrap(normalizeEnvelope(response(204), undefined));
    expect(result.contract).toBe("empty");
    expect(result.data).toBeUndefined();
  });

  it("fails loudly on a 2xx that is not a success envelope", () => {
    const result = normalizeEnvelope(response(200), { id: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.contract).toBe("unparsed");
      expect(result.error.code).toBe("internal_error");
    }
  });
});

describe("normalizeEnvelope: errors", () => {
  it("reads a standard validation error with field details", () => {
    const result = normalizeEnvelope(response(422), standardValidation);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const error = result.error;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("validation_failed");
    expect(error.contract).toBe("standard");
    expect(error.details).toEqual([{ field: "amount", code: "greater_than", message: "Amount must be greater than 0" }]);
    expect(error.messages).toEqual(["Amount must be greater than 0"]);
    expect(error.requestId).toBe("5f0c1a2b-validation");
    expect(error.status).toBe(422);
  });

  it("keeps an account outcome's next steps, dropping malformed entries", () => {
    const body = {
      success: false,
      error: {
        code: "business_rule_violation",
        message: "m",
        details: [
          {
            code: "auth.no_account",
            next_steps: [
              { action: "join_workspace", available: true, requires: "registration_link" },
              { action: "create_workspace", available: false },
              { available: true },
              "nonsense",
            ],
          },
        ],
      },
      request_id: "r",
      message: "m",
      errors: [],
    };
    const result = normalizeEnvelope(response(422), body);
    if (result.ok) throw new Error("expected a failure");
    expect(result.error.details).toEqual([
      {
        code: "auth.no_account",
        nextSteps: [
          { action: "join_workspace", available: true, requires: "registration_link" },
          { action: "create_workspace", available: false },
        ],
      },
    ]);
  });

  it("leaves nextSteps out when the detail has none", () => {
    const body = { success: false, error: { code: "business_rule_violation", message: "m", details: [{ code: "otp.invalid" }] }, request_id: "r", message: "m", errors: [] };
    const result = normalizeEnvelope(response(422), body);
    if (result.ok) throw new Error("expected a failure");
    expect(result.error.details).toEqual([{ code: "otp.invalid" }]);
  });

  it.each(API_ERROR_CODES)("keeps every standard code as-is: %s", (code) => {
    const body = { success: false, error: { code, message: "m", details: [] }, request_id: "r", message: "m", errors: [] };
    const result = normalizeEnvelope(response(400), body);
    expect(!result.ok && result.error.code).toBe(code);
  });

  it("derives the code from the status for a legacy 403, which also covers a CSRF refusal", () => {
    const result = normalizeEnvelope(response(403, { "X-Request-Id": "hdr-403" }), legacyForbidden);
    expect(!result.ok && result.error.code).toBe("forbidden");
    expect(!result.ok && result.error.contract).toBe("legacy");
    expect(!result.ok && result.error.message).toBe("Forbidden");
    expect(!result.ok && result.error.requestId).toBe("hdr-403");
  });

  it("maps a legacy 404 to not_found", () => {
    const result = normalizeEnvelope(response(404), legacyNotFound);
    expect(!result.ok && result.error.code).toBe("not_found");
  });

  it("maps the Devise 401 body to unauthenticated", () => {
    const result = normalizeEnvelope(response(401), deviseUnauthenticated);
    expect(!result.ok && result.error.code).toBe("unauthenticated");
    expect(!result.ok && result.error.contract).toBe("devise");
    expect(!result.ok && result.error.message).toBe(deviseUnauthenticated.error);
  });

  it("reads Retry-After on a 429", () => {
    const body = { success: false, error: { code: "rate_limited", message: "Slow down", details: [] }, request_id: "r", message: "", errors: [] };
    const result = normalizeEnvelope(response(429, { "Retry-After": "30" }), body);
    expect(!result.ok && result.error.retryAfterSeconds).toBe(30);
  });

  it("handles a non-JSON error page", () => {
    const result = normalizeEnvelope(response(502), "<html>Bad gateway</html>");
    expect(!result.ok && result.error.code).toBe("internal_error");
    expect(!result.ok && result.error.contract).toBe("unparsed");
  });

  it("unwrap throws the ApiError", () => {
    expect(() => unwrap(normalizeEnvelope(response(404), legacyNotFound))).toThrow(ApiError);
    try {
      unwrap(normalizeEnvelope(response(404), legacyNotFound));
    } catch (error) {
      expect(isApiError(error)).toBe(true);
    }
  });
});

describe("fromFetchResult", () => {
  it("uses data on success and error on failure, as openapi-fetch returns them", () => {
    const ok = fromFetchResult({ data: standardEmptyMeta, response: response(200) });
    expect(ok.ok && ok.data).toEqual({ id: 1 });

    const failed = fromFetchResult({ error: legacyForbidden, response: response(403) });
    expect(!failed.ok && failed.error.code).toBe("forbidden");
  });
});

describe("codeForStatus", () => {
  it.each([
    [400, "bad_request"],
    [401, "unauthenticated"],
    [403, "forbidden"],
    [404, "not_found"],
    [409, "conflict"],
    [422, "validation_failed"],
    [429, "rate_limited"],
    [500, "internal_error"],
    [503, "service_unavailable"],
    [405, "bad_request"],
  ] as const)("%i → %s", (status, code) => {
    expect(codeForStatus(status)).toBe(code);
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("12")).toBe(12);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
    const now = Date.parse("2026-12-16T10:00:00Z");
    expect(parseRetryAfter("Wed, 16 Dec 2026 10:00:45 GMT", now)).toBe(45);
  });
});
