/**
 * Business discovery and self-service join requests (Work Pulse 2026-12-25):
 * searchBusinessDirectory, validateBusinessJoinProfile and submitBusinessJoinRequest.
 *
 * Contact verification is off for now (Work Pulse 2026-12-26: OTP delivery is not
 * operational), so the request is submitted without a code and the applicant's phone
 * and email reach the business unverified. The OTP endpoints of the directory flow
 * answer 404 meanwhile and are not called.
 *
 * Work Pulse decides everything: whether a business accepts requests, whether the
 * data is valid, whether a request is created. The business is named only by the
 * opaque, signed directory id the search returned; Work Pulse resolves it again on
 * submission and binds the request to it.
 *
 * submitBusinessJoinRequest is multipart (the two ID photos) and is sent with
 * XMLHttpRequest, the only browser API that reports upload progress. It goes to the
 * same documented endpoint with the same CSRF header as the pinned client, and its
 * answer is read by the same envelope normalizer (@3asb/core).
 */
import type { components } from "@3asb/api";
import { ApiError, normalizeEnvelope, unwrap, type ApiErrorDetail, type ApiSuccess } from "@3asb/core";
import { api, call, csrf, NetworkError } from "./client";

export type JoinProfile = components["schemas"]["JoinRequestProfile"];

/** One business in the public directory: only the fields the contract publishes. */
export interface DirectoryBusiness {
  id: string;
  name: string;
  branchCount: number;
  acceptingRequests: boolean;
  /** Same-origin path of the logo, or null. */
  logoUrl: string | null;
}

export interface DirectoryPage {
  businesses: DirectoryBusiness[];
  /** The next page to ask for, or null at the end. */
  nextPage: number | null;
  total: number | null;
}

/** Searches need at least this many characters (Work Pulse refuses shorter queries). */
export const MIN_SEARCH_LENGTH = 2;
const PAGE_SIZE = 20;

function broken(success: ApiSuccess<unknown>): ApiError {
  return new ApiError({ status: success.status, code: "internal_error", message: "", requestId: success.requestId, contract: "unparsed" });
}

function readBusiness(value: unknown): DirectoryBusiness | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const { id, name } = row;
  if (typeof id !== "string" || id === "" || typeof name !== "string") return null;
  const branchCount = typeof row["branch_count"] === "number" && row["branch_count"] >= 0 ? row["branch_count"] : 0;
  const logo = row["logo_url"];
  return {
    id,
    name,
    branchCount,
    acceptingRequests: row["accepting_requests"] === true,
    // Only a same-origin path is used as an image source.
    logoUrl: typeof logo === "string" && logo.startsWith("/api/v1/business_directory/") ? logo : null,
  };
}

/** GET /business_directory (searchBusinessDirectory). Public: no session needed. */
export async function searchBusinesses(query: string, page: number, signal?: AbortSignal): Promise<DirectoryPage> {
  const success = unwrap(
    await call(() =>
      api().GET("/api/v1/business_directory", { params: { query: { q: query, page, per_page: PAGE_SIZE } }, signal }),
    ),
  );
  if (!Array.isArray(success.data)) throw broken(success);
  const businesses = success.data.map(readBusiness);
  if (businesses.some((business) => business === null)) throw broken(success);
  const pagination = success.meta.pagination;
  return {
    businesses: businesses as DirectoryBusiness[],
    nextPage: typeof pagination?.next_page === "number" ? pagination.next_page : null,
    total: typeof pagination?.total === "number" ? pagination.total : null,
  };
}

/**
 * POST /business_join_requests/validate (validateBusinessJoinProfile). Resolves when the
 * data passes; a 422 validation_failed carries one detail per field (ApiError.details).
 */
export async function validateJoinProfile(businessId: string, profile: JoinProfile): Promise<void> {
  await csrf.ensureForSignIn();
  unwrap(await call(() => api().POST("/api/v1/business_join_requests/validate", { body: { business_id: businessId, profile } })));
}

export interface JoinSubmission {
  businessId: string;
  profile: JoinProfile;
  idFront: File;
  idBack: File;
  /** Upload progress, 0–1, while the photos are sent. */
  onProgress?: (fraction: number) => void;
}

const SUBMIT_PATH = "/api/v1/business_join_requests/submit";

/**
 * POST /business_join_requests/submit (submitBusinessJoinRequest), multipart. Resolves
 * when Work Pulse answers 202 "submitted" (also for an application it already has: it
 * never says which); any failure is an ApiError (a 422 validation_failed names the
 * fields, including id_front / id_back) or a NetworkError.
 */
export async function submitJoinRequest({ businessId, profile, idFront, idBack, onProgress }: JoinSubmission): Promise<void> {
  const token = await csrf.ensureForSignIn();
  const form = new FormData();
  form.append("business_id", businessId);
  for (const [field, value] of Object.entries(profile)) {
    if (typeof value === "string" && value !== "") form.append(`profile[${field}]`, value);
  }
  form.append("profile[id_front]", idFront, idFront.name);
  form.append("profile[id_back]", idBack, idBack.name);

  const { status, headers, body } = await new Promise<{ status: number; headers: Headers; body: unknown }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${window.location.origin}${SUBMIT_PATH}`);
    request.withCredentials = true;
    request.setRequestHeader("Accept", "application/json");
    request.setRequestHeader("X-CSRF-Token", token);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    });
    request.addEventListener("load", () => {
      onProgress?.(1);
      const parsed = parseJson(request.responseText);
      const responseHeaders = new Headers();
      const retryAfter = request.getResponseHeader("Retry-After");
      if (retryAfter) responseHeaders.set("Retry-After", retryAfter);
      resolve({ status: request.status, headers: responseHeaders, body: parsed });
    });
    request.addEventListener("error", () => reject(new NetworkError(new Error("upload failed"))));
    request.addEventListener("abort", () => reject(new NetworkError(new Error("upload aborted"))));
    request.send(form);
  });
  unwrap(normalizeEnvelope({ status, headers }, body));
}

function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Work Pulse's refusal detail when the business does not accept join requests (its own setting). */
export const NOT_ACCEPTING_CODE = "join_request.not_accepting";

/**
 * Whether Work Pulse refused because the business does not accept join requests: validate and submit
 * answer 422 business_rule_violation with this detail code, also when the business switched them off
 * after the search.
 */
export function isNotAcceptingRequests(error: unknown): boolean {
  return error instanceof ApiError && error.details.some((detail) => detail.code === NOT_ACCEPTING_CODE);
}

/** The field-level details of a validation_failed answer, keyed by field ("" when none is named). */
export function fieldErrors(error: unknown): Map<string, ApiErrorDetail> | null {
  if (!(error instanceof ApiError) || error.code !== "validation_failed") return null;
  const fields = new Map<string, ApiErrorDetail>();
  for (const detail of error.details) {
    const field = detail.field ?? "";
    if (!fields.has(field)) fields.set(field, detail);
  }
  return fields;
}
