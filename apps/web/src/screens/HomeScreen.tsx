import { formatBusinessDate } from "@3asb/core";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { FormattedMessage } from "react-intl";
import { meQueryOptions } from "../api/session";
import { EmptyState } from "../components/States";
import { useLocale } from "../i18n/LocaleProvider";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { GROUP_LABELS, visibleGroups } from "../navigation/sections";
import styles from "./HomeScreen.module.css";

/**
 * Home: who and where the user is, from /me only. "Today" is the business date
 * from the API, never the device clock (architecture §5.4).
 */
export function HomeScreen() {
  const t = useT();
  const { formatSettings } = useLocale();
  const { data: me } = useSuspenseQuery(meQueryOptions);
  const summaryId = useId();
  const sectionsId = useId();
  useDocumentTitle(t("nav.home"));

  const groups = visibleGroups(me.access);
  const role = me.access.role === "owner" ? t("home.roleOwner") : t("home.roleStaff");
  const assignedRole = me.access.assigned_role?.name;

  return (
    <div className={styles.home}>
      <h1>
        <FormattedMessage id="home.greeting" values={{ name: <bdi>{me.user.first_name || me.user.full_name}</bdi> }} />
      </h1>

      <section className={styles.summary} aria-labelledby={summaryId}>
        <h2 id={summaryId}>
          <bdi>{me.business.name}</bdi>
        </h2>
        <dl className={styles.facts}>
          <div>
            <dt>{t("home.businessDate")}</dt>
            <dd className="figures">{formatBusinessDate(me.business.business_date, formatSettings, { dateStyle: "full" })}</dd>
          </div>
          <div>
            <dt>{t("home.access")}</dt>
            <dd>
              {role}
              {assignedRole ? (
                <>
                  {" · "}
                  <FormattedMessage id="home.assignedRole" values={{ role: <bdi>{assignedRole}</bdi> }} />
                </>
              ) : null}
              {" · "}
              {t("home.branches", { count: me.access.branches.length })}
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.sections} aria-labelledby={sectionsId}>
        <h2 id={sectionsId}>{t("home.sectionsTitle")}</h2>
        {groups.length === 0 ? (
          <EmptyState title={t("home.sectionsEmpty")} />
        ) : (
          <>
            <p className={styles.muted}>{t("home.sectionsNotice")}</p>
            {groups.map(({ group, sections }) => (
              <div key={group} className={styles.group}>
                <h3 className={styles.groupTitle}>{t(GROUP_LABELS[group])}</h3>
                <ul className={styles.cards}>
                  {sections.map((section) => (
                    <li key={section.id}>
                      <Link to="/$section" params={{ section: section.id }} className={styles.card}>
                        {t(section.label)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
