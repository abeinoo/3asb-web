import type { AppLocale } from "@3asb/core";
import type { ReactNode } from "react";
import arHorizontal from "../../../../docs/brand/identity/logo-v1/svg/lockup-ar-horizontal-black.svg";
import enHorizontal from "../../../../docs/brand/identity/logo-v1/svg/lockup-en-horizontal-black.svg";
import { Icon, type IconName } from "../components/Icon";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { SkipLink } from "../screens/SkipLink";
import styles from "./Auth.module.css";
import { NuqtaMosaic } from "./NuqtaMosaic";

/**
 * Logo v1.0 black lockups, unmodified: a RELEASE CANDIDATE approved for
 * blind-reading testing only, not final. Ink on sand or white is an allowed
 * pairing (logo-v1 README); the logo is never recoloured to the candidate palette.
 * The 3 seal goes with English, the ع seal with Arabic.
 */
const LOCKUPS: Record<AppLocale, string> = { en: enHorizontal, ar: arHorizontal };

/**
 * What the Work Pulse product covers, as the brand panel names it. Inventory lives
 * in Work Pulse's own pages (FD-19), not yet in 3asb screens; the panel describes
 * the product, not this app's current screens.
 */
const FEATURES = [
  { icon: "shift", label: "auth.feature.attendance" },
  { icon: "stock", label: "auth.feature.inventory" },
  { icon: "report", label: "auth.feature.reports" },
] as const satisfies readonly { icon: IconName; label: string }[];

/**
 * Sign-in and onboarding, in the Concept 3 (Nuqta) CANDIDATE palette (draft, not the
 * approved identity): the form on white Paper on the reading-start side, and a Sand
 * brand panel with a Nuqta tile composition and the tagline at the end.
 *
 * One logo per view, always at the top-start corner with the language switch at
 * the end: the horizontal lockup, symbol on the reading-start side (the 3 in LTR,
 * the ع in RTL), with half the symbol's height clear around it (logo-v1 README).
 * Below 64rem the top bar and a tile strip with the tagline form a Sand header,
 * and the form sits on a Paper sheet over it.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const t = useT();

  return (
    <div className={styles.layout}>
      <SkipLink />
      <div className={styles.formSide}>
        {/* Two Marigold quarter-circles from the Nuqta shape kit, at the form side's start corners (wide screens only). */}
        <span className={styles.cornerArc} data-corner="start" aria-hidden="true" />
        <span className={styles.cornerArc} data-corner="end" aria-hidden="true" />
        <header className={styles.bar}>
          <img className={styles.barLogo} src={LOCKUPS[locale]} alt={t("app.name")} />
          <LanguageSwitch withIcon />
        </header>
        <main id="main" tabIndex={-1} className={styles.main}>
          <div className={styles.panel}>{children}</div>
        </main>
      </div>
      <aside className={styles.brand} aria-label={t("auth.brandLabel")}>
        <div className={styles.brandInner}>
          <NuqtaMosaic variant="panel" />
          <NuqtaMosaic variant="strip" />
          <p className={styles.tagline}>
            <span className={styles.taglineCore}>{t("auth.taglineCore")}</span>{" "}
            <span className={styles.taglineTotal}>
              {t("auth.taglineAdds")}
              <span className={styles.taglineNuqta} aria-hidden="true" />
            </span>
          </p>
          <ul className={styles.features} aria-label={t("auth.featuresLabel")}>
            {FEATURES.map(({ icon, label }) => (
              <li key={label} className={styles.feature}>
                <span className={styles.featureTile}>
                  <Icon name={icon} />
                </span>
                <span className={styles.featureLabel}>{t(label)}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
