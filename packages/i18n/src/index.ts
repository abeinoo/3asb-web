/**
 * Shared message catalogs (FD-09):
 * - common: the API error-code messages, so the UI can translate `error.code`
 *   itself (FD-16) and use the server's text only as a fallback (Phase 1);
 * - shell: session, app shell and navigation copy in ICU syntax (Phase 2).
 *
 * Every catalog is DRAFT. The Arabic catalog needs native review before release.
 */
import type { ApiErrorCode, AppLocale } from "@3asb/core";
import arCommon from "../catalogs/ar/common.json";
import arShell from "../catalogs/ar/shell.json";
import enCommon from "../catalogs/en/common.json";
import enShell from "../catalogs/en/shell.json";

export type CatalogStatus = "draft";

export interface CommonCatalog {
  $meta: { status: CatalogStatus; review?: string; note: string };
  /** Exactly one message per standard `error.code`; checked at compile time below. */
  errors: Record<ApiErrorCode, string>;
}

// `satisfies` fails the typecheck if a catalog misses an error code, has an
// extra one, or drops its draft status.
const ar = arCommon as typeof arCommon & { $meta: { status: CatalogStatus } } satisfies CommonCatalog;
const en = enCommon as typeof enCommon & { $meta: { status: CatalogStatus } } satisfies CommonCatalog;

type ExtraKeys<C> = Exclude<keyof C, ApiErrorCode>;
const noExtraArabicKeys: ExtraKeys<typeof arCommon.errors> extends never ? true : false = true;
const noExtraEnglishKeys: ExtraKeys<typeof enCommon.errors> extends never ? true : false = true;
void noExtraArabicKeys;
void noExtraEnglishKeys;

export const commonCatalogs: Readonly<Record<AppLocale, CommonCatalog>> = Object.freeze({ ar, en });

/** The UI's own message for an API error code, in the given locale. */
export function errorMessage(locale: AppLocale, code: ApiErrorCode): string {
  return commonCatalogs[locale].errors[code];
}

// ---------------------------------------------------------------------------
// Shell catalog (Phase 2): session, app shell and navigation copy, in ICU
// message syntax for react-intl. DRAFT; the Arabic needs native review.
// ---------------------------------------------------------------------------

/** Every shell message id. English is the source; Arabic must have exactly the same ids. */
export type ShellMessageId = keyof typeof enShell.messages;

export interface ShellCatalog {
  $meta: { status: CatalogStatus; review?: string; note: string };
  messages: Record<ShellMessageId, string>;
}

// Compile-time parity: a missing or extra Arabic id fails the typecheck.
type MissingArabicIds = Exclude<ShellMessageId, keyof typeof arShell.messages>;
type ExtraArabicIds = Exclude<keyof typeof arShell.messages, ShellMessageId>;
const arabicShellComplete: MissingArabicIds extends never ? true : MissingArabicIds = true;
const arabicShellNoExtras: ExtraArabicIds extends never ? true : ExtraArabicIds = true;
void arabicShellComplete;
void arabicShellNoExtras;

const arShellCatalog = arShell as typeof arShell & { $meta: { status: CatalogStatus } } satisfies ShellCatalog;
const enShellCatalog = enShell as typeof enShell & { $meta: { status: CatalogStatus } } satisfies ShellCatalog;

export const shellCatalogs: Readonly<Record<AppLocale, ShellCatalog>> = Object.freeze({
  ar: arShellCatalog,
  en: enShellCatalog,
});
