import { describe, expect, it } from "vitest";
import { businessToday, formatBusinessDate, isIsoDate } from "./business-date";
import type { FormatSettings } from "./locale";

const en: FormatSettings = { locale: "en", numberingSystem: "latn", calendar: "gregory" };
const arLatn: FormatSettings = { locale: "ar", numberingSystem: "latn", calendar: "gregory" };
const hijri: FormatSettings = { locale: "en", numberingSystem: "latn", calendar: "islamic-umalqura" };

describe("isIsoDate", () => {
  it("accepts real calendar dates only", () => {
    expect(isIsoDate("2026-12-16")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-12-16T00:00:00Z")).toBe(false);
  });
});

describe("businessToday", () => {
  it("returns the business_date Rails computed, never the device date", () => {
    expect(businessToday({ business_date: "2026-12-15" })).toBe("2026-12-15");
  });

  it("rejects a malformed value", () => {
    expect(() => businessToday({ business_date: "15/12/2026" })).toThrow(RangeError);
  });
});

describe("formatBusinessDate", () => {
  it("does not shift the day, whatever the device timezone", () => {
    expect(formatBusinessDate("2026-12-16", en, { year: "numeric", month: "2-digit", day: "2-digit" })).toBe(
      "12/16/2026",
    );
    expect(formatBusinessDate("2026-01-01", en, { year: "numeric", month: "short", day: "numeric" })).toBe(
      "Jan 1, 2026",
    );
  });

  it("formats in Arabic", () => {
    expect(formatBusinessDate("2026-12-16", arLatn, { day: "numeric", month: "long" })).toContain("ديسمبر");
  });

  it("switches calendar through the one setting (Hijri is deferred, FD-17)", () => {
    const text = formatBusinessDate("2026-12-16", hijri, { year: "numeric", month: "long", day: "numeric" });
    expect(text).toMatch(/AH/);
  });

  it("rejects invalid input", () => {
    expect(() => formatBusinessDate("2026-02-30", en)).toThrow(RangeError);
  });
});
