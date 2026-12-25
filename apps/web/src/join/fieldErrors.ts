import type { ApiErrorDetail } from "@3asb/core";
import type { ShellMessageId } from "@3asb/i18n";

/**
 * Work Pulse's validation codes for a join request's fields (details[].code), in
 * the UI's own words (FD-16: never the server's text). An unknown code falls
 * back to a general "check this" message.
 */
const BY_CODE: Record<string, ShellMessageId> = {
  blank: "joinRequest.fieldError.blank",
  invalid: "joinRequest.fieldError.invalid",
  needs_two_parts: "joinRequest.fieldError.needs_two_parts",
  invalid_national_id: "joinRequest.fieldError.invalid_national_id",
  in_future: "joinRequest.fieldError.in_future",
  too_old: "joinRequest.fieldError.too_old",
  before_birth: "joinRequest.fieldError.before_birth",
  too_long: "joinRequest.fieldError.too_long",
  too_short: "joinRequest.fieldError.too_short",
  invalid_content_type: "joinRequest.fieldError.invalid_content_type",
  file_too_large: "joinRequest.fieldError.file_too_large",
};

export function fieldErrorMessageId(detail: ApiErrorDetail): ShellMessageId {
  return (detail.code && BY_CODE[detail.code]) || "joinRequest.fieldError.invalid";
}

/** The ID photo fields; every other field is on the information step. */
export const DOCUMENT_FIELDS = ["id_front", "id_back"] as const;
export type DocumentField = (typeof DOCUMENT_FIELDS)[number];

export function isDocumentField(field: string): field is DocumentField {
  return (DOCUMENT_FIELDS as readonly string[]).includes(field);
}

/** Accepted photo types and size, as Work Pulse enforces them (JPEG, PNG, WebP; 10 MB). */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** A local check before upload (Work Pulse checks again): the code the server would give. */
export function photoProblem(file: File): "invalid_content_type" | "file_too_large" | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "invalid_content_type";
  if (file.size > PHOTO_MAX_BYTES) return "file_too_large";
  return null;
}
