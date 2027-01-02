import { SUPPORTED_LOCALES } from "@3asb/core";
import { describe, expect, it } from "vitest";
import arLegal from "../catalogs/ar/legal.json";
import enLegal from "../catalogs/en/legal.json";
import {
  LEGAL_PATHS,
  legalCatalogs,
  legalPlaceholders,
  legalTexts,
  parseLegalInline,
  type LegalBlock,
  type LegalDocument,
  type LegalDocumentId,
} from "./legal";

const ARABIC_LETTER = /[؀-ۿ]/;
const DOCUMENTS: LegalDocumentId[] = ["privacy", "deletion"];
/** The verified privacy inbox (owner-confirmed 2026-12-31). */
const PRIVACY_EMAIL = "privacy@3asb.com";
const PRIVACY_MAILTO = `mailto:${PRIVACY_EMAIL}`;
/** The product name is written in both scripts in both languages. */
const withoutProductName = (text: string) => text.replaceAll("عصب", "").replaceAll("3asb", "");

const shape = (block: LegalBlock) => ("ul" in block ? `ul:${block.ul.length}` : "p" in block ? "p" : "h3");
const links = (document: LegalDocument) =>
  legalTexts(document).flatMap((text) => parseLegalInline(text).filter((part) => part.kind === "link"));

describe("legal inline markup", () => {
  it("splits text, links and placeholders in order", () => {
    expect(parseLegalInline("See [the policy](/privacy-policy) or write to [[To be provided: email]].")).toEqual([
      { kind: "text", text: "See " },
      { kind: "link", text: "the policy", href: "/privacy-policy" },
      { kind: "text", text: " or write to " },
      { kind: "placeholder", text: "To be provided: email" },
      { kind: "text", text: "." },
    ]);
  });

  it("leaves text without markup whole", () => {
    expect(parseLegalInline("Plain (text) [here].")).toEqual([{ kind: "text", text: "Plain (text) [here]." }]);
  });
});

describe("legal catalogs", () => {
  it("are drafts that need legal review, and the Arabic needs native review", () => {
    expect(enLegal.$meta.status).toBe("draft");
    expect(arLegal.$meta.status).toBe("draft");
    expect(enLegal.$meta.legalReview).toBe("needs-legal-review");
    expect(arLegal.$meta.legalReview).toBe("needs-legal-review");
    expect(arLegal.$meta.review).toBe("needs-native-review");
  });

  it.each(DOCUMENTS)("%s: Arabic and English have the same sections, blocks, links and placeholder count", (id) => {
    const en = legalCatalogs.en[id];
    const ar = legalCatalogs.ar[id];
    expect(ar.sections.map((section) => section.id)).toEqual(en.sections.map((section) => section.id));
    expect(ar.summary.length).toBe(en.summary.length);
    for (const [index, section] of en.sections.entries()) {
      expect(ar.sections[index]!.blocks.map(shape), section.id).toEqual(section.blocks.map(shape));
    }
    expect(links(ar).map((link) => link.href)).toEqual(links(en).map((link) => link.href));
    expect(legalPlaceholders(ar).length).toBe(legalPlaceholders(en).length);
  });

  it.each(DOCUMENTS)("%s: section ids are unique anchors", (id) => {
    for (const locale of SUPPORTED_LOCALES) {
      const ids = legalCatalogs[locale][id].sections.map((section) => section.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const anchor of ids) expect(anchor).toMatch(/^[a-z][a-z-]*$/);
    }
  });

  it.each(DOCUMENTS)("%s: no empty text, Arabic in ar, no Arabic in en (beyond the product name)", (id) => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const text of legalTexts(legalCatalogs[locale][id])) {
        expect(text.trim(), `${locale}.${id}`).not.toBe("");
        if (locale === "en") expect(ARABIC_LETTER.test(withoutProductName(text)), text).toBe(false);
      }
      const prose = legalTexts(legalCatalogs[locale][id]).join(" ");
      if (locale === "ar") expect(ARABIC_LETTER.test(prose)).toBe(true);
    }
  });

  it.each(DOCUMENTS)("%s: links go to https, the other legal pages or the privacy inbox only", (id) => {
    const allowed: string[] = [...Object.values(LEGAL_PATHS), PRIVACY_MAILTO];
    for (const locale of SUPPORTED_LOCALES) {
      for (const link of links(legalCatalogs[locale][id])) {
        expect(link.href.startsWith("https://") || allowed.includes(link.href), link.href).toBe(true);
        if (link.href.startsWith("mailto:")) expect(link.text).toBe(PRIVACY_EMAIL);
      }
    }
  });

  it("the Privacy Policy has the fourteen required sections, in order", () => {
    expect(legalCatalogs.en.privacy.sections.map((section) => section.id)).toEqual([
      "introduction",
      "account",
      "employees",
      "attendance",
      "documents",
      "whatsapp",
      "google",
      "use",
      "sharing",
      "security-retention",
      "rights",
      "children",
      "changes",
      "contact",
    ]);
  });

  it.each(DOCUMENTS)("%s: gives the privacy contact as a mailto link in both languages", (id) => {
    for (const locale of SUPPORTED_LOCALES) {
      const mailto = links(legalCatalogs[locale][id]).filter((link) => link.href === PRIVACY_MAILTO);
      expect(mailto.length, locale).toBeGreaterThan(0);
      for (const placeholder of legalPlaceholders(legalCatalogs[locale][id])) {
        expect(placeholder).not.toMatch(/contact email|بريد التواصل/);
      }
    }
  });

  it("marks every owner-provided fact as a placeholder in both languages", () => {
    // The facts that must never be invented: identity of the operator, contact,
    // dates and the legal points that depend on the applicable law.
    const en = [...legalPlaceholders(legalCatalogs.en.privacy), ...legalPlaceholders(legalCatalogs.en.deletion)];
    for (const fact of [
      "effective date",
      "legal name of the operating company",
      "legal name and registration details",
      "registered address",
      "hosting provider",
      "minimum age",
      "response time",
    ]) {
      expect(en.some((placeholder) => placeholder.includes(fact)), fact).toBe(true);
    }
    for (const placeholder of en) expect(placeholder.startsWith("To be provided: ")).toBe(true);
    const ar = [...legalPlaceholders(legalCatalogs.ar.privacy), ...legalPlaceholders(legalCatalogs.ar.deletion)];
    for (const placeholder of ar) expect(placeholder.startsWith("يُستكمل: ")).toBe(true);
  });
});
