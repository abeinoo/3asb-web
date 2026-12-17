/**
 * Business dates (architecture §5.4).
 *
 * "Today" is /me `business.business_date`, which Rails derives from the business
 * timezone and `business_day_start_hour`. The client never derives it from the
 * device clock and never re-implements the day boundary: that rule stays in Rails.
 */
import type { MeBusiness } from "@3asb/api";
import { intlLocaleTag, type FormatSettings } from "./locale";

/** A calendar date as the API sends it: "YYYY-MM-DD", no time, no zone. */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(value: string): [number, number, number] | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  if (y === undefined || m === undefined || d === undefined) return null;
  const year = Number.parseInt(y, 10);
  const month = Number.parseInt(m, 10);
  const day = Number.parseInt(d, 10);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const real =
    probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  return real ? [year, month, day] : null;
}

export function isIsoDate(value: unknown): value is IsoDate {
  return typeof value === "string" && parts(value) !== null;
}

/** The business's "today", exactly as Rails computed it. */
export function businessToday(business: Pick<MeBusiness, "business_date">): IsoDate {
  if (!isIsoDate(business.business_date)) {
    throw new RangeError(`Invalid business_date from /me: ${JSON.stringify(business.business_date)}`);
  }
  return business.business_date;
}

export type DateStyle = Omit<Intl.DateTimeFormatOptions, "timeZone" | "calendar" | "numberingSystem" | "timeStyle" | "hour" | "minute" | "second">;

/**
 * Formats a date-only value. It is pinned to UTC on purpose: a calendar date has
 * no time zone, so it must not shift a day in either direction on any device.
 */
export function formatBusinessDate(
  date: IsoDate,
  settings: FormatSettings,
  style: DateStyle = { dateStyle: "medium" },
): string {
  const ymd = parts(date);
  if (!ymd) throw new RangeError(`Expected a YYYY-MM-DD date, received ${JSON.stringify(date)}`);
  const [year, month, day] = ymd;
  return new Intl.DateTimeFormat(intlLocaleTag(settings), { ...style, timeZone: "UTC" }).format(
    Date.UTC(year, month - 1, day),
  );
}
