import type { ReactNode } from "react";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { Logo } from "../components/Logo";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { SkipLink } from "./SkipLink";
import styles from "./PublicFrame.module.css";

/** The frame for pages outside the session: sign-in and full-page errors. */
export function PublicFrame({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const t = useT();
  return (
    <div className={styles.frame}>
      <SkipLink />
      <header className={styles.bar}>
        <Logo locale={locale} label={t("app.name")} />
        <LanguageSwitch />
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.panel}>{children}</div>
      </main>
    </div>
  );
}
