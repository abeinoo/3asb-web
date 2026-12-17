import { getRouteApi, Link } from "@tanstack/react-router";
import { EmptyState } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { findSection } from "../navigation/sections";
import styles from "./Screen.module.css";

const route = getRouteApi("/_app/$section");

/**
 * A section that later phases build (3 and 4). Phase 2 does not build workforce
 * screens, so this is an honest empty state: no data is fetched or shown.
 */
export function SectionScreen() {
  const t = useT();
  const { section: id } = route.useParams();
  const section = findSection(id);
  const title = section ? t(section.label) : id;
  useDocumentTitle(title);
  return (
    <div className={styles.screen}>
      <h1>{title}</h1>
      <EmptyState
        title={t("section.unavailableTitle", { section: title })}
        action={
          <Link to="/" className={styles.textLink}>
            {t("section.backHome")}
          </Link>
        }
      >
        <p>{t("section.unavailableBody")}</p>
      </EmptyState>
    </div>
  );
}
