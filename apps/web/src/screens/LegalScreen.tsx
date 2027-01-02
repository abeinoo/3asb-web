import { LEGAL_PATHS, legalCatalogs, legalPlaceholders, parseLegalInline, type LegalBlock, type LegalDocumentId, type LegalPath } from "@3asb/i18n/legal";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, type MouseEvent, type ReactNode } from "react";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { Logo } from "../components/Logo";
import { useLocale } from "../i18n/LocaleProvider";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import styles from "./LegalScreen.module.css";
import { SkipLink } from "./SkipLink";

const INTERNAL_PATHS: readonly string[] = Object.values(LEGAL_PATHS);
const isInternal = (href: string): href is LegalPath => INTERNAL_PATHS.includes(href);

/** Inline text with its links and owner placeholders (`@3asb/i18n/legal` markup). */
function Inline({ source }: { source: string }) {
  return parseLegalInline(source).map((part, index) => {
    if (part.kind === "text") return part.text;
    if (part.kind === "placeholder") {
      return (
        <mark key={index} className={styles.placeholder} data-placeholder="">
          [{part.text}]
        </mark>
      );
    }
    return isInternal(part.href) ? (
      <Link key={index} to={part.href} className={styles.link}>
        {part.text}
      </Link>
    ) : part.href.startsWith("mailto:") ? (
      // An email address stays left-to-right inside Arabic text.
      <a key={index} href={part.href} className={styles.link} dir="ltr">
        {part.text}
      </a>
    ) : (
      <a key={index} href={part.href} className={styles.link} rel="noopener noreferrer">
        {part.text}
      </a>
    );
  });
}

function Block({ block }: { block: LegalBlock }): ReactNode {
  if ("ul" in block) {
    return (
      <ul className={styles.list}>
        {block.ul.map((item) => (
          <li key={item}>
            <Inline source={item} />
          </li>
        ))}
      </ul>
    );
  }
  if ("h3" in block) return <h3 className={styles.subheading}>{block.h3}</h3>;
  return (
    <p>
      <Inline source={block.p} />
    </p>
  );
}

/** Scrolls to a section and moves focus to its heading, without a router navigation (like SkipLink). */
function goToSection(id: string, smooth: boolean) {
  const heading = document.getElementById(id);
  if (!heading) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
  heading.scrollIntoView?.({ block: "start", behavior: smooth && !reduce ? "smooth" : "auto" });
  heading.focus({ preventScroll: true });
}

/**
 * A public legal page (FD-52): the Privacy Policy or the data deletion
 * instructions. Open to everyone, signed in or not, and asks Work Pulse nothing.
 * The text comes from the draft legal catalogs; while it still contains owner
 * placeholders, a draft notice says so.
 */
export function LegalScreen({ document: documentId }: { document: LegalDocumentId }) {
  const { locale } = useLocale();
  const t = useT();
  const catalog = legalCatalogs[locale];
  const legal = catalog[documentId];
  const isDraft = useMemo(() => legalPlaceholders(legal).length > 0, [legal]);
  useDocumentTitle(legal.title);

  // A shared link to one section (/privacy-policy#google) opens at that section.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id && legal.sections.some((section) => section.id === id)) goToSection(id, false);
    // Only on arrival: a language change keeps the reader where they are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  const onContentsClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    goToSection(id, true);
  };

  const related = (
    [
      ["privacy", LEGAL_PATHS.privacy],
      ["deletion", LEGAL_PATHS.deletion],
    ] as const
  ).filter(([id]) => id !== documentId);

  return (
    <div className={styles.frame}>
      <SkipLink />
      <header className={styles.bar}>
        <Link to="/" className={styles.home}>
          <Logo locale={locale} label={t("app.name")} />
        </Link>
        <LanguageSwitch withIcon />
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.layout}>
          <header className={styles.intro}>
            <h1>{legal.title}</h1>
            <p className={styles.updated}>
              {catalog.ui.lastUpdated} <Inline source={legal.updated} />
            </p>
            {isDraft ? (
              <p role="note" className={styles.draft}>
                {catalog.ui.draftNotice}
              </p>
            ) : null}
            {legal.summary.map((paragraph) => (
              <p key={paragraph} className={styles.summary}>
                <Inline source={paragraph} />
              </p>
            ))}
          </header>

          <nav aria-labelledby="legal-contents" className={styles.contents}>
            <h2 id="legal-contents" className={styles.contentsTitle}>
              {catalog.ui.onThisPage}
            </h2>
            <ol>
              {legal.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} onClick={(event) => onContentsClick(event, section.id)}>
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className={styles.document}>
            {legal.sections.map((section) => (
              <section key={section.id} aria-labelledby={section.id} className={styles.section}>
                <h2 id={section.id} tabIndex={-1} className={styles.heading}>
                  {section.heading}
                </h2>
                {section.blocks.map((block, index) => (
                  <Block key={index} block={block} />
                ))}
              </section>
            ))}
          </article>
        </div>
      </main>

      <footer className={styles.footer}>
        <nav aria-label={catalog.ui.related}>
          <ul className={styles.footerLinks}>
            {related.map(([id, path]) => (
              <li key={id}>
                <Link to={path} className={styles.link}>
                  {catalog[id].title}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/sign-in" className={styles.link}>
                {catalog.ui.signIn}
              </Link>
            </li>
          </ul>
        </nav>
      </footer>
    </div>
  );
}

export function PrivacyPolicyScreen() {
  return <LegalScreen document="privacy" />;
}

export function DataDeletionScreen() {
  return <LegalScreen document="deletion" />;
}
