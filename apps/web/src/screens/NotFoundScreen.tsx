import { Link } from "@tanstack/react-router";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import styles from "./Screen.module.css";

export function NotFoundScreen() {
  const t = useT();
  useDocumentTitle(t("notFound.title"));
  return (
    <div className={styles.screen}>
      <h1>{t("notFound.title")}</h1>
      <p className={styles.muted}>{t("notFound.body")}</p>
      <Link to="/" className={styles.textLink}>
        {t("error.goHome")}
      </Link>
    </div>
  );
}
