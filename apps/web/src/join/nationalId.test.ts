import { describe, expect, it } from "vitest";
import { birthDateFromNationalId, localToday, nationalIdProblem, normalizeNationalId } from "./nationalId";

// Synthetic IDs: century digit + YYMMDD + 7 digits (governorate, serial, check digit).
const TODAY = "2026-12-27";
const id = (head: string) => `${head}0101234`;

describe("birthDateFromNationalId", () => {
  it("reads a 1900s birth date (century digit 2)", () => {
    expect(birthDateFromNationalId(id("2950412"), TODAY)).toBe("1995-04-12");
    expect(birthDateFromNationalId(id("2000101"), TODAY)).toBe("1900-01-01");
    expect(birthDateFromNationalId(id("2991231"), TODAY)).toBe("1999-12-31");
  });

  it("reads a 2000s birth date (century digit 3)", () => {
    expect(birthDateFromNationalId(id("3050607"), TODAY)).toBe("2005-06-07");
    expect(birthDateFromNationalId(id("3000101"), TODAY)).toBe("2000-01-01");
  });

  it("refuses an unsupported century digit", () => {
    for (const century of ["0", "1", "4", "9"]) {
      expect(birthDateFromNationalId(id(`${century}950412`), TODAY)).toBeNull();
    }
  });

  it("refuses months and days that do not exist", () => {
    expect(birthDateFromNationalId(id("2951312"), TODAY)).toBeNull(); // month 13
    expect(birthDateFromNationalId(id("2950012"), TODAY)).toBeNull(); // month 00
    expect(birthDateFromNationalId(id("2950400"), TODAY)).toBeNull(); // day 00
    expect(birthDateFromNationalId(id("2950431"), TODAY)).toBeNull(); // 31 April
    expect(birthDateFromNationalId(id("2950132"), TODAY)).toBeNull(); // 32 January
    expect(birthDateFromNationalId(id("2950131"), TODAY)).toBe("1995-01-31");
  });

  it("knows leap years, including the century rules", () => {
    expect(birthDateFromNationalId(id("2960229"), TODAY)).toBe("1996-02-29");
    expect(birthDateFromNationalId(id("2950229"), TODAY)).toBeNull(); // 1995 is not a leap year
    expect(birthDateFromNationalId(id("3000229"), TODAY)).toBe("2000-02-29"); // divisible by 400
    expect(birthDateFromNationalId(id("2000229"), TODAY)).toBeNull(); // 1900: divisible by 100 only
    expect(birthDateFromNationalId(id("3240229"), TODAY)).toBe("2024-02-29");
    expect(birthDateFromNationalId(id("3240230"), TODAY)).toBeNull();
  });

  it("refuses incomplete and malformed values", () => {
    for (const value of ["", "2", "2950412", "2950412010123", "295041201012345", "29504120101a34", "2950412 010123x", "+2950412010123"]) {
      expect(birthDateFromNationalId(value, TODAY)).toBeNull();
    }
  });

  it("accepts Arabic-Indic and Persian digits, spaces and dashes, as Work Pulse normalises them", () => {
    expect(birthDateFromNationalId("٢٩٥٠٤١٢٠١٠١٢٣٤", TODAY)).toBe("1995-04-12");
    expect(birthDateFromNationalId("۲۹۵۰۴۱۲۰۱۰۱۲۳۴", TODAY)).toBe("1995-04-12");
    expect(birthDateFromNationalId("2 950412 01-01234", TODAY)).toBe("1995-04-12");
    expect(normalizeNationalId("٢٩٥ ٠٤١٢-٠١٠١٢٣٤")).toBe("29504120101234");
  });

  it("refuses a birth date after today, and accepts today", () => {
    expect(birthDateFromNationalId(id("3261228"), TODAY)).toBeNull(); // tomorrow
    expect(birthDateFromNationalId(id("3300101"), TODAY)).toBeNull(); // 2030
    expect(birthDateFromNationalId(id("3261227"), TODAY)).toBe("2026-12-27");
  });

  it("uses the device's calendar date by default", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(birthDateFromNationalId(id("2950412"))).toBe("1995-04-12");
  });
});

describe("nationalIdProblem", () => {
  it("is null for an ID that encodes a valid birth date", () => {
    expect(nationalIdProblem(id("2950412"), TODAY)).toBeNull();
    expect(nationalIdProblem("٢٩٥٠٤١٢٠١٠١٢٣٤", TODAY)).toBeNull();
  });

  it("says blank for nothing typed, so the required rule speaks", () => {
    expect(nationalIdProblem("", TODAY)).toBe("blank");
    expect(nationalIdProblem("  ", TODAY)).toBe("blank");
  });

  it("says length for anything but 14 digits", () => {
    for (const value of ["2950412", "2950412010123", "295041201012345", "29504120101a34", "A12345678"]) {
      expect(nationalIdProblem(value, TODAY)).toBe("length");
    }
  });

  it("says date for 14 digits that encode no valid birth date", () => {
    expect(nationalIdProblem(id("1950412"), TODAY)).toBe("date"); // century 1
    expect(nationalIdProblem(id("2951312"), TODAY)).toBe("date"); // month 13
    expect(nationalIdProblem(id("2950229"), TODAY)).toBe("date"); // 29 February 1995
    expect(nationalIdProblem(id("3261228"), TODAY)).toBe("date"); // tomorrow
  });
});
