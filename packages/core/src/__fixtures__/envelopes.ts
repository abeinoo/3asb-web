// Response bodies documented by Work Pulse @ c59055c0. openapi.yaml carries no
// response-body examples, so these are the documented shapes, each typed against
// the vendored schema with `satisfies` so they cannot drift from the contract.
//
// Sources:
//   standardSuccess, standardValidation: docs/api/conventions.md §3 and §4
//   legacyForbidden:  openapi.yaml components.responses.Forbidden description
//   legacyNotFound:   openapi.yaml components.responses.NotFound description
//   deviseUnauthenticated: openapi.yaml components.schemas.DeviseUnauthenticated
import type {
  DeviseUnauthenticated,
  LegacyError,
  LegacySuccess,
  StandardError,
  StandardSuccess,
} from "@3asb/api";

export const standardSuccess = {
  success: true,
  data: [{ id: 7, amount: "1500.00", status: "issued" }],
  meta: {
    pagination: { page: 2, per_page: 25, total: 60, total_pages: 3, next_page: 3, previous_page: 1 },
  },
  request_id: "5f0c1a2b-standard",
} as const satisfies StandardSuccess;

export const standardEmptyMeta = {
  success: true,
  data: { id: 1 },
  meta: {},
  request_id: "req-empty-meta",
} as const satisfies StandardSuccess;

export const legacySuccess = {
  success: true,
  data: { id: 3, name: "Main branch" },
} as const satisfies LegacySuccess;

export const standardValidation = {
  success: false,
  error: {
    code: "validation_failed",
    message: "Validation failed.",
    details: [{ field: "amount", code: "greater_than", message: "Amount must be greater than 0" }],
  },
  request_id: "5f0c1a2b-validation",
  message: "Validation failed.",
  errors: ["Amount must be greater than 0"],
} as const satisfies StandardError;

export const legacyForbidden = {
  success: false,
  message: "Forbidden",
  errors: [],
} as const satisfies LegacyError;

export const legacyNotFound = {
  success: false,
  message: "Record not found",
  errors: [],
} as const satisfies LegacyError;

export const deviseUnauthenticated = {
  error: "You need to sign in or sign up before continuing.",
} as const satisfies DeviseUnauthenticated;
