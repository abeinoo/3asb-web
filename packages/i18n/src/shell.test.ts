import { SUPPORTED_LOCALES } from "@3asb/core";
import { describe, expect, it } from "vitest";
import arShell from "../catalogs/ar/shell.json";
import enShell from "../catalogs/en/shell.json";
import { shellCatalogs } from "./index";

const ARABIC_LETTER = /[؀-ۿ]/;
/** Ids whose text is deliberately in the other language: the language switch names the target language. */
const OTHER_LANGUAGE_IDS = new Set(["language.switch"]);

/** Top-level ICU argument names: `{name}`, `{count, plural, …}`. */
function argumentNames(message: string): string[] {
  return [...message.matchAll(/\{\s*([A-Za-z]\w*)\s*[,}]/g)].map((match) => match[1] ?? "").sort();
}

describe("shell catalogs", () => {
  it("ar and en have exactly the same message ids", () => {
    expect(Object.keys(arShell.messages).sort()).toEqual(Object.keys(enShell.messages).sort());
  });

  it("are marked draft, and Arabic is marked for native review", () => {
    expect(enShell.$meta.status).toBe("draft");
    expect(arShell.$meta.status).toBe("draft");
    expect(arShell.$meta.review).toBe("needs-native-review");
  });

  it("have no empty messages and use the right script per language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const [id, message] of Object.entries(shellCatalogs[locale].messages)) {
        expect(message.trim(), `${locale}.${id}`).not.toBe("");
        const expectArabic = (locale === "ar") !== OTHER_LANGUAGE_IDS.has(id);
        expect(ARABIC_LETTER.test(message), `${locale}.${id}`).toBe(expectArabic);
      }
    }
  });

  it("use the same ICU arguments in both languages", () => {
    for (const [id, english] of Object.entries(enShell.messages)) {
      const arabic = arShell.messages[id as keyof typeof arShell.messages];
      expect(argumentNames(arabic), id).toEqual(argumentNames(english));
    }
  });

  it("give every Arabic plural all six categories", () => {
    for (const [id, message] of Object.entries(arShell.messages)) {
      if (!message.includes(", plural,")) continue;
      for (const category of ["zero", "one", "two", "few", "many", "other"]) {
        expect(message, `${id} lacks ${category}`).toMatch(new RegExp(`\\b${category} \\{`));
      }
    }
  });

  it("use the Latin wordmark text in lowercase and the Arabic name in Arabic copy", () => {
    expect(enShell.messages["app.name"]).toBe("3asb");
    expect(arShell.messages["app.name"]).toBe("عصب");
    for (const message of Object.values(arShell.messages)) expect(message).not.toMatch(/3asb/i);
  });
});
