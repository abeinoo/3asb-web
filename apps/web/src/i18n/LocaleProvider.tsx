import { directionFor, type AppLocale, type FormatSettings, type TextDirection } from "@3asb/core";
import { shellCatalogs } from "@3asb/i18n";
import { createContext, use, useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { I18nProvider } from "react-aria-components";
import { IntlProvider } from "react-intl";
import { PROVISIONAL_CALENDAR, PROVISIONAL_NUMBERING_SYSTEM } from "../config/format";
import { applyDocumentLocale, storeLocale } from "./documentLocale";

interface LocaleContextValue {
  locale: AppLocale;
  direction: TextDirection;
  formatSettings: FormatSettings;
  /** The user's own choice: applied now and saved on this device (FD-16). */
  chooseLocale: (locale: AppLocale) => void;
  /** A locale from /me, applied only when the user has not chosen one on this device. */
  adoptLocale: (locale: AppLocale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
  initial: AppLocale;
  /** Whether `initial` came from the user's own stored choice. */
  initialIsChoice: boolean;
  children: ReactNode;
}

export function LocaleProvider({ initial, initialIsChoice, children }: LocaleProviderProps) {
  const [locale, setLocale] = useState<AppLocale>(initial);
  const [hasChoice, setHasChoice] = useState(initialIsChoice);

  useLayoutEffect(() => applyDocumentLocale(locale), [locale]);

  const chooseLocale = useCallback((next: AppLocale) => {
    storeLocale(next);
    setHasChoice(true);
    setLocale(next);
  }, []);

  const adoptLocale = useCallback(
    (next: AppLocale) => {
      if (!hasChoice) setLocale(next);
    },
    [hasChoice],
  );

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      direction: directionFor(locale),
      formatSettings: { locale, numberingSystem: PROVISIONAL_NUMBERING_SYSTEM, calendar: PROVISIONAL_CALENDAR },
      chooseLocale,
      adoptLocale,
    }),
    [locale, chooseLocale, adoptLocale],
  );

  return (
    <LocaleContext value={value}>
      <IntlProvider locale={locale} messages={shellCatalogs[locale].messages} defaultLocale="en">
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </IntlProvider>
    </LocaleContext>
  );
}

export function useLocale(): LocaleContextValue {
  const value = use(LocaleContext);
  if (!value) throw new Error("useLocale must be used inside <LocaleProvider>");
  return value;
}
