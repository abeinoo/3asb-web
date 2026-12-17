import { directionFor, LOCALE_STORAGE_KEY, resolveLocale, toAppLocale, type AppLocale } from "@3asb/core";
import faviconAr from "../../../../docs/brand/identity/logo-v1/svg/favicon-ar.svg";
import faviconEn from "../../../../docs/brand/identity/logo-v1/svg/favicon.svg";

/** The value saved on this device by the user's own choice (FD-16), if any. */
export function storedLocale(): AppLocale | null {
  try {
    return toAppLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return null; // storage blocked (privacy mode): fall through to the other sources
  }
}

export function storeLocale(locale: AppLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Not persisted; the choice still applies to this tab.
  }
}

/** Before /me is known: stored choice → browser languages → Arabic (architecture §7). */
export function initialLocale(): AppLocale {
  return resolveLocale({ stored: storedLocale(), deviceLanguages: navigator.languages });
}

/**
 * Applies a locale to the document: lang, dir, and the favicon whose symbol
 * speaks that script (logo-v1 README; per-locale favicon is draft decision L1).
 */
export function applyDocumentLocale(locale: AppLocale): void {
  const root = document.documentElement;
  root.lang = locale;
  root.dir = directionFor(locale);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = locale === "ar" ? faviconAr : faviconEn;
}
