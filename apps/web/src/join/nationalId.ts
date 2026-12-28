import { toAsciiDigits } from "@3asb/core";

/**
 * The birth date encoded in an Egyptian national ID: digit 1 is the century
 * (2 → 1900s, 3 → 2000s), digits 2–7 are YYMMDD. The same rule as Work Pulse's
 * EmployeeDataRequests::VerificationChecks.birth_date_from_national_id, and the
 * same digit normalisation as its EmployeeProfileFields (Arabic-Indic and
 * Persian digits, spaces and dashes).
 *
 * Only a complete Egyptian ID is read. Any other value (incomplete, malformed,
 * an unsupported century, a day that does not exist, a date after `today`) gives
 * null: the join form then has no date of birth and shows an error on the ID.
 */
const CENTURIES: Readonly<Record<string, number>> = { "2": 1900, "3": 2000 };
const EGYPTIAN_NATIONAL_ID = /^\d{14}$/;

/** The ID as Work Pulse stores it: ASCII digits, without spaces or dashes. */
export function normalizeNationalId(value: string): string {
  return toAsciiDigits(value).replace(/[\s-]/g, "");
}

/** Today's calendar date on this device, as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The encoded birth date as YYYY-MM-DD, or null when the value is not a valid Egyptian national ID. */
export function birthDateFromNationalId(value: string, today: string = localToday()): string | null {
  const id = normalizeNationalId(value);
  if (!EGYPTIAN_NATIONAL_ID.test(id)) return null;

  const century = CENTURIES[id.charAt(0)];
  if (century === undefined) return null;

  const year = century + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;

  const date = isoDate(year, month, day);
  // ISO dates compare correctly as text.
  return date > today ? null : date;
}

/**
 * Why a value gives no birth date: "blank" (nothing typed), "length" (not 14
 * digits) or "date" (14 digits, but an unsupported century, a day that does not
 * exist, or a date after `today`); null when it gives one.
 */
export function nationalIdProblem(value: string, today: string = localToday()): "blank" | "length" | "date" | null {
  const id = normalizeNationalId(value);
  if (id === "") return "blank";
  if (!EGYPTIAN_NATIONAL_ID.test(id)) return "length";
  return birthDateFromNationalId(id, today) === null ? "date" : null;
}

function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one (UTC, so no time-zone shift).
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
