/**
 * Legal documents (FD-52): the Privacy Policy and the data deletion
 * instructions, in Arabic and English.
 *
 * Kept apart from the shell catalog because they are long, structured documents
 * rather than UI messages, and only the legal pages load them (their own chunk,
 * via the `@3asb/i18n/legal` subpath).
 *
 * Inline markup inside a text:
 * - `[[To be provided: …]]` marks information the owner must supply. Rendered as a
 *   visible placeholder; a document that still has one shows a draft notice.
 * - `[label](href)` is a link. `href` is an https URL or one of LEGAL_PATHS.
 *
 * Every text is DRAFT and needs legal review; the Arabic also needs native review.
 */
import type { AppLocale } from "@3asb/core";
import arLegal from "../catalogs/ar/legal.json";
import enLegal from "../catalogs/en/legal.json";
import type { CatalogStatus } from "./index";

/** One block of a section: a paragraph, a bulleted list, or a sub-heading. */
export type LegalBlock = { p: string } | { ul: string[] } | { h3: string };

export interface LegalSection {
  /** Stable anchor id, the same in every locale. */
  id: string;
  heading: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  title: string;
  /** Shown under the title: the version date of this document. */
  updated: string;
  summary: string[];
  sections: LegalSection[];
}

export interface LegalUi {
  /** Accessible name of the table of contents. */
  onThisPage: string;
  /** Label before the version date. */
  lastUpdated: string;
  /** Shown while a document still contains a placeholder. */
  draftNotice: string;
  /** Accessible name of the links to the other legal pages. */
  related: string;
  signIn: string;
}

export interface LegalCatalog {
  $meta: { status: CatalogStatus; review?: string; legalReview: string; note: string };
  ui: LegalUi;
  privacy: LegalDocument;
  deletion: LegalDocument;
}

export type LegalDocumentId = "privacy" | "deletion";

/** The app paths a legal text may link to. */
export const LEGAL_PATHS = {
  privacy: "/privacy-policy",
  deletion: "/data-deletion",
  signIn: "/sign-in",
} as const;

export type LegalPath = (typeof LEGAL_PATHS)[keyof typeof LEGAL_PATHS];

// `satisfies` fails the typecheck if a catalog is missing a field or has a wrong shape.
const ar = arLegal as typeof arLegal & { $meta: { status: CatalogStatus } } satisfies LegalCatalog;
const en = enLegal as typeof enLegal & { $meta: { status: CatalogStatus } } satisfies LegalCatalog;

export const legalCatalogs: Readonly<Record<AppLocale, LegalCatalog>> = Object.freeze({ ar, en });

/** A piece of inline text: plain text, a link, or an owner placeholder. */
export type LegalInline =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "placeholder"; text: string };

const INLINE = /\[\[([^\]]+)\]\]|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Splits a text into plain runs, links and placeholders. */
export function parseLegalInline(source: string): LegalInline[] {
  const parts: LegalInline[] = [];
  let last = 0;
  for (const match of source.matchAll(INLINE)) {
    const index = match.index;
    if (index > last) parts.push({ kind: "text", text: source.slice(last, index) });
    if (match[1] !== undefined) parts.push({ kind: "placeholder", text: match[1] });
    else parts.push({ kind: "link", text: match[2]!, href: match[3]! });
    last = index + match[0].length;
  }
  if (last < source.length) parts.push({ kind: "text", text: source.slice(last) });
  return parts;
}

/** Every text of a document, in reading order (title, date, summary, headings, blocks). */
export function legalTexts(document: LegalDocument): string[] {
  const texts = [document.title, document.updated, ...document.summary];
  for (const section of document.sections) {
    texts.push(section.heading);
    for (const block of section.blocks) {
      if ("ul" in block) texts.push(...block.ul);
      else texts.push("p" in block ? block.p : block.h3);
    }
  }
  return texts;
}

/** The owner placeholders still in a document, in reading order. */
export function legalPlaceholders(document: LegalDocument): string[] {
  return legalTexts(document).flatMap((text) =>
    parseLegalInline(text).flatMap((part) => (part.kind === "placeholder" ? [part.text] : [])),
  );
}
