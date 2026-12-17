import type { AppLocale } from "@3asb/core";
import arBlack from "../../../../docs/brand/identity/logo-v1/svg/lockup-ar-horizontal-black.svg";
import arWhite from "../../../../docs/brand/identity/logo-v1/svg/lockup-ar-horizontal-white.svg";
import enBlack from "../../../../docs/brand/identity/logo-v1/svg/lockup-en-horizontal-black.svg";
import enWhite from "../../../../docs/brand/identity/logo-v1/svg/lockup-en-horizontal-white.svg";
import styles from "./Logo.module.css";

/**
 * Logo v1.0 horizontal lockup: a RELEASE CANDIDATE approved for blind-reading
 * testing only, not final (logo-v1/README.md). The 3 symbol goes with English
 * and LTR, the ع symbol with Arabic and RTL. Ink on light surfaces, white on
 * dark ones; never saffron on white.
 */
const LOCKUPS: Record<AppLocale, { light: string; dark: string }> = {
  en: { light: enBlack, dark: enWhite },
  ar: { light: arBlack, dark: arWhite },
};

export interface LogoProps {
  locale: AppLocale;
  /** Accessible name: the product name in the current language. */
  label: string;
  size?: "small" | "large";
}

export function Logo({ locale, label, size = "small" }: LogoProps) {
  const lockup = LOCKUPS[locale];
  return (
    <picture className={styles.logo} data-size={size}>
      <source media="(prefers-color-scheme: dark)" srcSet={lockup.dark} />
      <img src={lockup.light} alt={label} />
    </picture>
  );
}
