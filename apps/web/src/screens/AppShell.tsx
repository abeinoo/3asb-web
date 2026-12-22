import { resolveLocale } from "@3asb/core";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { meQueryOptions, signOut } from "../api/session";
import { Button } from "../components/Button";
import { LanguageSwitch } from "../components/LanguageSwitch";
import { Logo } from "../components/Logo";
import { Notice } from "../components/States";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { useSessionLifecycle } from "../session/lifecycle";
import { NavList } from "./NavList";
import { SkipLink } from "./SkipLink";
import styles from "./AppShell.module.css";

/**
 * The signed-in frame: header, navigation (a sidebar from 48rem, a menu sheet
 * below it), and the page. Everything shown comes from /me.
 */
export function AppShell() {
  const t = useT();
  const { locale, adoptLocale } = useLocale();
  const { data: me } = useSuspenseQuery(meQueryOptions);
  const lifecycle = useSessionLifecycle();
  const [menuOpen, setMenuOpen] = useState(false);

  // The user's own device choice wins; otherwise follow the account (architecture §7).
  useEffect(() => {
    adoptLocale(resolveLocale({ me, deviceLanguages: navigator.languages }));
  }, [me, adoptLocale]);

  const signOutMutation = useMutation({ mutationFn: signOut, onSuccess: () => lifecycle.signedOut() });

  const signOutButton = (
    <Button variant="quiet" onPress={() => !signOutMutation.isPending && signOutMutation.mutate()}>
      {signOutMutation.isPending ? t("shell.signingOut") : t("shell.signOut")}
    </Button>
  );
  // Signed in with a phone code: an API-only session that the Rails pages of the same
  // browser do not share, so it is named (Work Pulse phone_otp_sign_in.md §8.11).
  const phoneRealm = me.session.realm === "api_cookie";
  const account = (
    <p className={styles.accountName}>
      {/* Screen readers hear the full sentence; the screen shows only the name. */}
      <span className="visually-hidden">
        {t(phoneRealm ? "shell.accountLabelPhone" : "shell.accountLabel", { name: me.user.full_name })}
      </span>
      <bdi aria-hidden="true">{me.user.full_name}</bdi>
      {phoneRealm ? (
        <span aria-hidden="true" className={styles.accountRealm}>
          {t("shell.viaPhone")}
        </span>
      ) : null}
    </p>
  );

  return (
    <div className={styles.shell}>
      <SkipLink />
      <header className={styles.header}>
        <div className={styles.headerStart}>
          <div className={styles.menuButton}>
            <Button variant="quiet" aria-expanded={menuOpen} onPress={() => setMenuOpen(true)}>
              {t("shell.menuOpen")}
            </Button>
          </div>
          <Link to="/" className={styles.homeLink}>
            <Logo locale={locale} label={t("app.name")} />
          </Link>
        </div>
        <div className={styles.headerEnd}>
          <LanguageSwitch />
          <div className={styles.account}>
            {account}
            {signOutButton}
          </div>
        </div>
      </header>

      <div className={styles.body}>
        <nav className={styles.sidebar} aria-label={t("shell.navLabel")}>
          <NavList access={me.access} />
        </nav>
        <main id="main" tabIndex={-1} className={styles.main}>
          {signOutMutation.isError ? <Notice tone="error">{t("shell.signOutFailed")}</Notice> : null}
          <p role="status" className="visually-hidden">
            {signOutMutation.isPending ? t("shell.signingOut") : ""}
          </p>
          <Outlet />
        </main>
      </div>

      <ModalOverlay isOpen={menuOpen} onOpenChange={setMenuOpen} isDismissable className={styles.overlay}>
        <Modal className={styles.sheet}>
          <Dialog className={styles.sheetDialog}>
            <div className={styles.sheetHeader}>
              <Heading slot="title" className="visually-hidden">
                {t("shell.navLabel")}
              </Heading>
              <Logo locale={locale} label={t("app.name")} />
              <Button variant="quiet" onPress={() => setMenuOpen(false)}>
                {t("shell.menuClose")}
              </Button>
            </div>
            <nav aria-label={t("shell.navLabel")}>
              <NavList access={me.access} onNavigate={() => setMenuOpen(false)} />
            </nav>
            <div className={styles.sheetAccount}>
              {account}
              {signOutButton}
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </div>
  );
}
