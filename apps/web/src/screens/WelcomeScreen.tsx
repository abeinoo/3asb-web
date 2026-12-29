import { Link } from "@tanstack/react-router";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";

/**
 * Get Started: what Work Pulse actually supports for someone without an account.
 * Reached after a valid sign-in code for a number or address with no account
 * (FD-50, FD-51), never before one: sign-in has no separate link to it, so it
 * reveals nothing about an account that was not proven first. Its address is public.
 *
 * - Join an existing business → registration request through the business's invite link.
 * - My business already added me → first-time activation (enumeration-safe).
 * - Create a new business → not offered by Work Pulse; said plainly, no form (CG-011).
 */
export function WelcomeScreen() {
  const t = useT();
  useDocumentTitle(t("welcome.title"));
  return (
    <AuthLayout>
      <h1>{t("welcome.title")}</h1>
      <p className={styles.muted}>{t("welcome.intro")}</p>
      <ul className={styles.options}>
        <li className={styles.option}>
          <span aria-hidden="true" className={styles.optionTile} data-shape="half" />
          <div className={styles.optionText}>
            <Link to="/join" className={styles.optionTitle}>
              {t("welcome.joinTitle")}
            </Link>
            <p className={`${styles.muted} ${styles.small}`}>{t("welcome.joinBody")}</p>
          </div>
          <span aria-hidden="true" className={styles.optionChevron} />
        </li>
        <li className={styles.option}>
          <span aria-hidden="true" className={styles.optionTile} data-shape="quarter" />
          <div className={styles.optionText}>
            <Link to="/activate" className={styles.optionTitle}>
              {t("welcome.activateTitle")}
            </Link>
            <p className={`${styles.muted} ${styles.small}`}>{t("welcome.activateBody")}</p>
          </div>
          <span aria-hidden="true" className={styles.optionChevron} />
        </li>
        <li className={styles.option} data-unavailable>
          <span aria-hidden="true" className={styles.optionTile} data-shape="nuqta" />
          <div className={styles.optionText}>
            <h2 className={styles.optionTitle}>{t("welcome.registerTitle")}</h2>
            <span className={styles.badge}>{t("auth.notAvailableYet")}</span>
            <p className={`${styles.muted} ${styles.small}`}>{t("welcome.registerBody")}</p>
          </div>
        </li>
      </ul>
      <hr className={styles.divider} />
      <p>
        {t("welcome.haveAccount")}{" "}
        <Link to="/sign-in" className={styles.textLink}>
          {t("signIn.title")}
        </Link>
      </p>
    </AuthLayout>
  );
}
