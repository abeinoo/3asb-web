import { describe, expect, it } from "vitest";
import type { FormatSettings } from "./locale";
import { InvalidDecimalError, formatDecimal, formatMoney, isDecimalString, withSupportedCurrencySymbol } from "./money";

const en: FormatSettings = { locale: "en", numberingSystem: "latn", calendar: "gregory" };
const arLatn: FormatSettings = { locale: "ar", numberingSystem: "latn", calendar: "gregory" };
const arArab: FormatSettings = { locale: "ar", numberingSystem: "arab", calendar: "gregory" };

// Intl inserts bidi marks (U+200F) and narrow no-break spaces; compare without them.
const visible = (text: string) => text.replace(/[\u200e\u200f\u061c]/g, "").replace(/[\u00a0\u202f]/g, " ");

describe("isDecimalString", () => {
  it.each(["0", "0.00", "1234.50", "-15.25", "98765432109876543.25"])("accepts %s", (value) => {
    expect(isDecimalString(value)).toBe(true);
  });
  it.each(["", "1,234.50", "1e3", "12.", ".5", " 1", "NaN", "Infinity", "+1"])("rejects %j", (value) => {
    expect(isDecimalString(value)).toBe(false);
  });
  it("rejects numbers: amounts must stay strings", () => {
    expect(isDecimalString(1234.5)).toBe(false);
  });
});

describe("formatMoney", () => {
  it("formats in English with Latin digits", () => {
    expect(visible(formatMoney("1234.50", { currency: "SAR" }, en))).toBe("SAR 1,234.50");
  });

  it("formats in Arabic with Latin digits (one setting, FD-17)", () => {
    expect(visible(formatMoney("1234.50", { currency: "SAR" }, arLatn))).toBe("1,234.50 ر.س.");
  });

  it("formats in Arabic with Arabic-Indic digits (the other value of the same setting)", () => {
    expect(visible(formatMoney("1234.50", { currency: "SAR" }, arArab))).toBe("١٬٢٣٤٫٥٠ ر.س.");
  });

  it("handles zero and negatives", () => {
    expect(visible(formatMoney("0", { currency: "EGP" }, en))).toBe("EGP 0.00");
    expect(visible(formatMoney("-15.25", { currency: "SAR" }, en))).toBe("-SAR 15.25");
    expect(visible(formatMoney("-15.25", { currency: "SAR" }, arLatn))).toContain("-15.25");
  });

  it("keeps large amounts exact (beyond float precision)", () => {
    // 98765432109876543.25 cannot be represented as a double; a float path would print ...544 or ...540.
    expect(visible(formatMoney("98765432109876543.25", { currency: "SAR" }, en))).toBe(
      "SAR 98,765,432,109,876,543.25",
    );
  });

  it("uses the currency's own minor units", () => {
    expect(visible(formatMoney("1.5", { currency: "KWD" }, en))).toBe("KWD 1.500");
  });

  it("rejects non-decimal input instead of guessing", () => {
    expect(() => formatMoney("1,234.50", { currency: "SAR" }, en)).toThrow(InvalidDecimalError);
    expect(() => formatMoney(1234.5 as unknown as string, { currency: "SAR" }, en)).toThrow(InvalidDecimalError);
    expect(() => formatMoney("1", { currency: "riyal" }, en)).toThrow(RangeError);
  });

  it("never outputs U+20C1, which the brand fonts lack (typography.md)", () => {
    const parts: Intl.NumberFormatPart[] = [
      { type: "currency", value: "\u20C1" },
      { type: "literal", value: " " },
      { type: "integer", value: "10" },
    ];
    expect(withSupportedCurrencySymbol(parts, en)).toBe("SAR 10");
    expect(withSupportedCurrencySymbol(parts, arLatn)).toBe("ر.س 10");
    expect(formatMoney("10", { currency: "SAR" }, en)).not.toContain("\u20C1");
  });
});

describe("formatDecimal", () => {
  it("formats non-currency decimals in both languages", () => {
    expect(formatDecimal("1234.5", en)).toBe("1,234.5");
    expect(visible(formatDecimal("1234.5", arArab))).toBe("١٬٢٣٤٫٥");
    expect(formatDecimal("8", en, { minimumFractionDigits: 2 })).toBe("8.00");
  });
});
