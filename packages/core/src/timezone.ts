/**
 * Business timezone handling (FD-22, architecture §5.4 and §11.3).
 *
 * Times are shown in the business timezone from /me, never the device's. The
 * stored value is normally an IANA id, but the contract also allows Rails names
 * ("Riyadh"), which Intl rejects. Resolution order:
 *   1. the value as-is, if Intl accepts it;
 *   2. the Rails name mapped through ActiveSupport's table;
 *   3. unknown: each timestamp is shown in its own ISO-8601 offset, and the
 *      caller is told so it can report the value.
 */
import { intlLocaleTag, type FormatSettings } from "./locale";
import { RAILS_TIME_ZONE_MAPPING } from "./timezone-mapping";

export type TimeZoneResolution =
  | { kind: "iana"; input: string; timeZone: string }
  | { kind: "rails-mapping"; input: string; timeZone: string }
  | { kind: "unknown"; input: string; timeZone: null };

const resolutionCache = new Map<string, TimeZoneResolution>();

export function isIntlTimeZone(name: string): boolean {
  if (name.trim() === "") return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(input: string): TimeZoneResolution {
  const cached = resolutionCache.get(input);
  if (cached) return cached;

  let resolution: TimeZoneResolution;
  if (isIntlTimeZone(input)) {
    resolution = { kind: "iana", input, timeZone: input };
  } else {
    const mapped = Object.hasOwn(RAILS_TIME_ZONE_MAPPING, input) ? RAILS_TIME_ZONE_MAPPING[input] : undefined;
    resolution =
      mapped !== undefined && isIntlTimeZone(mapped)
        ? { kind: "rails-mapping", input, timeZone: mapped }
        : { kind: "unknown", input, timeZone: null };
  }
  resolutionCache.set(input, resolution);
  return resolution;
}

/** ISO-8601 date-time with an explicit offset, as the API sends it. */
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** The UTC offset written in an ISO-8601 timestamp, in minutes ("+03:00" → 180, "Z" → 0). */
export function isoOffsetMinutes(iso: string): number {
  const match = ISO_WITH_OFFSET.exec(iso);
  if (!match || match[1] === undefined) {
    throw new RangeError(`Expected an ISO-8601 timestamp with an offset, received ${JSON.stringify(iso)}`);
  }
  const offset = match[1];
  if (offset === "Z") return 0;
  const sign = offset.startsWith("-") ? -1 : 1;
  const digits = offset.slice(1).replace(":", "");
  const hours = Number.parseInt(digits.slice(0, 2), 10);
  const minutes = Number.parseInt(digits.slice(2, 4), 10);
  return sign * (hours * 60 + minutes);
}

export type DateTimeStyle = Omit<Intl.DateTimeFormatOptions, "timeZone" | "calendar" | "numberingSystem">;

export interface FormatDateTimeOptions {
  /** /me `business.timezone`, exactly as the API returns it. */
  businessTimeZone: string;
  style?: DateTimeStyle;
  /** Called when the business timezone could not be resolved, so the caller can report it. */
  onUnknownTimeZone?: (input: string) => void;
}

const DEFAULT_STYLE: DateTimeStyle = { dateStyle: "medium", timeStyle: "short" };

/** Formats an API timestamp in the business timezone. */
export function formatDateTime(iso: string, options: FormatDateTimeOptions, settings: FormatSettings): string {
  const offset = isoOffsetMinutes(iso); // validates the input
  const instant = Date.parse(iso);
  const style = options.style ?? DEFAULT_STYLE;
  const resolution = resolveTimeZone(options.businessTimeZone);

  if (resolution.timeZone !== null) {
    return new Intl.DateTimeFormat(intlLocaleTag(settings), { ...style, timeZone: resolution.timeZone }).format(
      instant,
    );
  }

  // Fallback: show the wall-clock time the server wrote, in the timestamp's own offset.
  options.onUnknownTimeZone?.(resolution.input);
  return new Intl.DateTimeFormat(intlLocaleTag(settings), { ...style, timeZone: "UTC" }).format(
    instant + offset * 60_000,
  );
}
