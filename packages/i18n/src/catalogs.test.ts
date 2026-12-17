import { API_ERROR_CODES, SUPPORTED_LOCALES } from "@3asb/core";
import { describe, expect, it } from "vitest";
import arCommon from "../catalogs/ar/common.json";
import enCommon from "../catalogs/en/common.json";
import { commonCatalogs, errorMessage } from "./index";

const ARABIC_LETTER = /[؀-ۿ]/;

describe("common catalogs", () => {
  it("ar and en have exactly the same keys", () => {
    expect(Object.keys(arCommon.errors).sort()).toEqual(Object.keys(enCommon.errors).sort());
  });

  it("cover exactly the standard error codes from the API contract", () => {
    expect(Object.keys(enCommon.errors).sort()).toEqual([...API_ERROR_CODES].sort());
  });

  it("are marked draft, and Arabic is marked for native review", () => {
    expect(arCommon.$meta.status).toBe("draft");
    expect(enCommon.$meta.status).toBe("draft");
    expect(arCommon.$meta.review).toBe("needs-native-review");
  });

  it("have no empty messages, Arabic text in ar, and no Arabic in en", () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const code of API_ERROR_CODES) {
        const message = errorMessage(locale, code);
        expect(message.trim(), `${locale}.${code}`).not.toBe("");
        expect(ARABIC_LETTER.test(message), `${locale}.${code}`).toBe(locale === "ar");
      }
    }
  });

  it("use no ICU placeholders yet, so no message can render a raw {argument}", () => {
    for (const catalog of Object.values(commonCatalogs)) {
      for (const message of Object.values(catalog.errors)) expect(message).not.toMatch(/[{}]/);
    }
  });
});

describe("Arabic plural support for future ICU messages", () => {
  it("the runtime exposes all six Arabic plural categories", () => {
    const categories = new Intl.PluralRules("ar").resolvedOptions().pluralCategories;
    expect([...categories].sort()).toEqual(["few", "many", "one", "other", "two", "zero"]);
  });

  it.each([
    [0, "zero"],
    [1, "one"],
    [2, "two"],
    [3, "few"],
    [10, "few"],
    [11, "many"],
    [99, "many"],
    [100, "other"],
    [102, "other"],
  ])("ar: %i → %s", (count, category) => {
    expect(new Intl.PluralRules("ar").select(count)).toBe(category);
  });

  it("English has one/other", () => {
    expect([...new Intl.PluralRules("en").resolvedOptions().pluralCategories].sort()).toEqual(["one", "other"]);
  });
});
