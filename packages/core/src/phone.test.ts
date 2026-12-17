import { describe, expect, it } from "vitest";
import {
  composePhoneLogin,
  DIAL_CODES,
  hasEnoughPhoneDigits,
  isInternationalInput,
  looksLikeEmail,
  toAsciiDigits,
} from "./phone";

describe("composePhoneLogin", () => {
  it("adds the selected country's code and drops one national trunk 0", () => {
    expect(composePhoneLogin("EG", "010 1234 5678")).toBe("+201012345678");
    expect(composePhoneLogin("EG", "1012345678")).toBe("+201012345678");
    expect(composePhoneLogin("SA", "055 123 4567")).toBe("+966551234567");
  });

  it("sends an international number as typed, whatever country is selected", () => {
    expect(composePhoneLogin("EG", "+966 55 123 4567")).toBe("+966551234567");
    expect(composePhoneLogin("EG", "00966551234567")).toBe("+966551234567");
    expect(isInternationalInput(" +20 10")).toBe(true);
    expect(isInternationalInput("010")).toBe(false);
  });

  it("accepts Arabic-Indic and Persian digits", () => {
    expect(toAsciiDigits("٠١٠١٢٣٤٥٦٧٨")).toBe("01012345678");
    expect(toAsciiDigits("۰۱۰")).toBe("010");
    expect(composePhoneLogin("EG", "٠١٠١٢٣٤٥٦٧٨")).toBe("+201012345678");
    expect(composePhoneLogin("EG", "٠٠٢٠١٠١٢٣٤٥٦٧٨")).toBe("+201012345678");
  });

  it("returns null when no digits were typed", () => {
    expect(composePhoneLogin("EG", "  ")).toBeNull();
    expect(composePhoneLogin("EG", "abc")).toBeNull();
  });

  it("falls back to Egypt for an unknown region", () => {
    expect(composePhoneLogin("ZZ", "01012345678")).toBe("+201012345678");
  });
});

describe("shape checks (Rails validates)", () => {
  it("asks for enough digits to be a phone number", () => {
    expect(hasEnoughPhoneDigits("010 12")).toBe(false);
    expect(hasEnoughPhoneDigits("010 1234")).toBe(true);
    expect(hasEnoughPhoneDigits("٠١٠١٢٣٤")).toBe(true);
  });

  it("checks an email only for something@something", () => {
    expect(looksLikeEmail("a@b")).toBe(true);
    expect(looksLikeEmail("person@example.test ")).toBe(true);
    expect(looksLikeEmail("person")).toBe(false);
    expect(looksLikeEmail("a b@c")).toBe(false);
  });
});

describe("DIAL_CODES", () => {
  it("lists each region once, with digits-only calling codes", () => {
    const regions = DIAL_CODES.map((entry) => entry.region);
    expect(new Set(regions).size).toBe(regions.length);
    for (const entry of DIAL_CODES) {
      expect(entry.region).toMatch(/^[A-Z]{2}$/);
      expect(entry.dial).toMatch(/^\d{1,3}$/);
    }
    expect(regions[0]).toBe("EG");
  });
});
