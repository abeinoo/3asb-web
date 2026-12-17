import type { MeContext } from "@3asb/api";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { useT } from "../i18n/useT";
import { GROUP_LABELS, visibleGroups } from "../navigation/sections";
import styles from "./NavList.module.css";

export interface NavListProps {
  access: Pick<MeContext["access"], "permissions">;
  /** Called after a link is followed (closes the mobile menu). */
  onNavigate?: () => void;
}

/**
 * The sections this user may see, as /me hints them (a UI hint only; Rails
 * authorizes every request). The current page is marked with aria-current and
 * weight, with the saffron bar as the view's one signature accent (colors.md).
 */
export function NavList({ access, onNavigate }: NavListProps) {
  const t = useT();
  const idPrefix = useId();
  const groups = visibleGroups(access);
  return (
    <ul className={styles.list}>
      <li>
        <Link to="/" activeOptions={{ exact: true }} className={styles.link} onClick={onNavigate}>
          {t("nav.home")}
        </Link>
      </li>
      {groups.map(({ group, sections }) => {
        const labelId = `${idPrefix}-${group}`;
        return (
          <li key={group} className={styles.group}>
            <span id={labelId} className={styles.groupLabel}>
              {t(GROUP_LABELS[group])}
            </span>
            <ul className={styles.list} aria-labelledby={labelId}>
              {sections.map((section) => (
                <li key={section.id}>
                  <Link
                    to="/$section"
                    params={{ section: section.id }}
                    className={styles.link}
                    onClick={onNavigate}
                  >
                    {t(section.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
