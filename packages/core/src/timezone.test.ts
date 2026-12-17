import { describe, expect, it, vi } from "vitest";
import type { FormatSettings } from "./locale";
import { formatDateTime, isIntlTimeZone, isoOffsetMinutes, resolveTimeZone } from "./timezone";
import { RAILS_TIME_ZONE_MAPPING } from "./timezone-mapping";

const en: FormatSettings = { locale: "en", numberingSystem: "latn", calendar: "gregory" };
const arArab: FormatSettings = { locale: "ar", numberingSystem: "arab", calendar: "gregory" };
const timeOnly = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
const visible = (text: string) => text.replace(/[\u200e\u200f\u061c]/g, "");

describe("resolveTimeZone", () => {
  it("uses IANA ids as-is (what every Work Pulse writer stores, §11.3)", () => {
    expect(resolveTimeZone("Asia/Riyadh")).toEqual({ kind: "iana", input: "Asia/Riyadh", timeZone: "Asia/Riyadh" });
    expect(resolveTimeZone("Africa/Cairo").kind).toBe("iana");
    expect(resolveTimeZone("UTC").kind).toBe("iana");
  });

  it("maps Rails names that Intl rejects", () => {
    expect(isIntlTimeZone("Riyadh")).toBe(false);
    expect(resolveTimeZone("Riyadh")).toEqual({ kind: "rails-mapping", input: "Riyadh", timeZone: "Asia/Riyadh" });
    expect(resolveTimeZone("Cairo")).toEqual({ kind: "rails-mapping", input: "Cairo", timeZone: "Africa/Cairo" });
    expect(resolveTimeZone("Eastern Time (US & Canada)").timeZone).toBe("America/New_York");
  });

  it("reports unknown values without guessing", () => {
    expect(resolveTimeZone("Mars/Olympus")).toEqual({ kind: "unknown", input: "Mars/Olympus", timeZone: null });
    expect(resolveTimeZone("").kind).toBe("unknown");
    expect(resolveTimeZone("toString").kind).toBe("unknown");
  });

  it("every mapped IANA target is accepted by this runtime's Intl", () => {
    const rejected = Object.values(RAILS_TIME_ZONE_MAPPING).filter((zone) => !isIntlTimeZone(zone));
    expect(rejected).toEqual([]);
    expect(Object.keys(RAILS_TIME_ZONE_MAPPING)).toHaveLength(152);
  });
});

describe("isoOffsetMinutes", () => {
  it.each([
    ["2026-12-16T09:30:00+03:00", 180],
    ["2026-12-16T09:30:00.123+0530", 330],
    ["2026-12-16T09:30:00-05:00", -300],
    ["2026-12-16T09:30:00Z", 0],
  ])("%s → %i", (iso, minutes) => {
    expect(isoOffsetMinutes(iso)).toBe(minutes);
  });

  it("rejects timestamps without an offset", () => {
    expect(() => isoOffsetMinutes("2026-12-16T09:30:00")).toThrow(RangeError);
    expect(() => isoOffsetMinutes("16/12/2026")).toThrow(RangeError);
  });
});

describe("formatDateTime", () => {
  const instant = "2026-12-16T06:30:00Z"; // 09:30 in Riyadh, 08:30 in Cairo

  it("shows the business timezone, not the device's", () => {
    expect(formatDateTime(instant, { businessTimeZone: "Asia/Riyadh", style: timeOnly }, en)).toBe("09:30");
    expect(formatDateTime(instant, { businessTimeZone: "Africa/Cairo", style: timeOnly }, en)).toBe("08:30");
  });

  it("gives the same result for a Rails name and its IANA id", () => {
    expect(formatDateTime(instant, { businessTimeZone: "Riyadh", style: timeOnly }, en)).toBe("09:30");
  });

  it("falls back to the timestamp's own offset and reports the unknown value", () => {
    const report = vi.fn();
    const text = formatDateTime(
      "2026-12-16T09:30:00+03:00",
      { businessTimeZone: "Not/AZone", style: timeOnly, onUnknownTimeZone: report },
      en,
    );
    expect(text).toBe("09:30");
    expect(report).toHaveBeenCalledWith("Not/AZone");
  });

  it("formats in Arabic with the configured digits", () => {
    expect(visible(formatDateTime(instant, { businessTimeZone: "Asia/Riyadh", style: timeOnly }, arArab))).toBe(
      "٠٩:٣٠",
    );
  });
});
