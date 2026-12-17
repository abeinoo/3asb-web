/**
 * Locale, direction and formatting settings shared by every formatter.
 *
 * Numeral system and calendar are DEFERRED until the launch market is chosen
 * (FD-17). They are therefore required settings with no default here: the app
 * passes one value, so the eventual decision is a one-line change.
 */

export const SUPPORTED_LOCALES = ["ar", "en"] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];
export type TextDirection = "rtl" | "ltr";

/** Latin digits (0–9) or Arabic-Indic digits (٠–٩). Deferred: FD-17, typography.md decision T1. */
export type NumberingSystem = "latn" | "arab";
/** Gregorian or Umm al-Qura Hijri. Deferred: FD-17. */
export type CalendarSystem = "gregory" | "islamic-umalqura";

export interface FormatSettings {
  locale: AppLocale;
  numberingSystem: NumberingSystem;
  calendar: CalendarSystem;
}

/** Device storage key for the user's own language choice (FD-16). Holds no credential. */
export const LOCALE_STORAGE_KEY = "3asb.locale";

/** The locale used when nothing else applies (architecture §7). */
export const FALLBACK_LOCALE: AppLocale = "ar";

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function directionFor(locale: AppLocale): TextDirection {
  return locale === "ar" ? "rtl" : "ltr";
}

/** Reads a BCP 47 tag ("ar-SA", "en-GB", "EN") down to a supported locale, or null. */
export function toAppLocale(tag: string | null | undefined): AppLocale | null {
  if (!tag) return null;
  const language = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isAppLocale(language) ? language : null;
}

export interface LocaleSources {
  /** The value saved on this device by the user's own choice (FD-16). */
  stored?: string | null;
  /** From GET /api/v1/me. */
  me?: {
    user?: { preferred_locale?: string | null };
    session?: { locale?: string | null };
    business?: { default_locale?: string | null };
  } | null;
  /** navigator.languages on web; the device locales on native. */
  deviceLanguages?: readonly string[];
}

/**
 * The starting locale. A choice the user made on this device wins (FD-16);
 * otherwise the Rails order is mirrored: user preference → session → business
 * default → device language → Arabic (architecture §7).
 */
export function resolveLocale(sources: LocaleSources): AppLocale {
  const candidates = [
    sources.stored,
    sources.me?.user?.preferred_locale,
    sources.me?.session?.locale,
    sources.me?.business?.default_locale,
    ...(sources.deviceLanguages ?? []),
  ];
  for (const candidate of candidates) {
    const locale = toAppLocale(candidate);
    if (locale) return locale;
  }
  return FALLBACK_LOCALE;
}

/** The BCP 47 tag `Intl` receives, with the numbering system and calendar as Unicode extensions. */
export function intlLocaleTag(settings: FormatSettings): string {
  return `${settings.locale}-u-ca-${settings.calendar}-nu-${settings.numberingSystem}`;
}
