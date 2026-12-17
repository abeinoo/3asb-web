import type { MouseEvent } from "react";
import { useT } from "../i18n/useT";
import styles from "./SkipLink.module.css";

/** WCAG 2.4.1. Moves focus itself, so the router never sees a hash change. */
export function SkipLink() {
  const t = useT();
  const skip = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById("main")?.focus();
  };
  return (
    <a href="#main" className={styles.skip} onClick={skip}>
      {t("app.skipToContent")}
    </a>
  );
}
