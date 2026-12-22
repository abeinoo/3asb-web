import { Link } from "@tanstack/react-router";
import type { RefObject } from "react";
import { Button } from "../components/Button";
import buttonStyles from "../components/Button.module.css";
import { Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { stepAvailable, type AccountOutcome } from "./accountOutcome";
import styles from "./Auth.module.css";

/**
 * How the identifier was proven: the typed email, a Google account (whose email is
 * never read here), or the mobile number a phone code was sent to (Work Pulse
 * phone_otp_sign_in.md §2.12: the number is proven first, the account decided after).
 */
export type OutcomeVia = { kind: "email"; email: string } | { kind: "google" } | { kind: "phone"; phone: string };

export interface AccountOutcomeStepProps {
  outcome: AccountOutcome;
  via: OutcomeVia;
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Back to the first sign-in step, with nothing of this attempt kept. */
  onRestart: () => void;
}

/** Bidi isolation for an address inside a sentence of either direction. */
function isolate(value: string): string {
  return "⁦" + value + "⁩";
}

/**
 * After a proven address with no session: what Work Pulse says can happen next.
 * Nothing here creates or links an account, and no token exists for this screen
 * to hold. Every action comes from `next_steps`; one the server marks
 * unavailable (or leaves out) is shown as not available, never as a form.
 */
export function AccountOutcomeStep({ outcome, via, headingRef, onRestart }: AccountOutcomeStepProps) {
  const t = useT();
  const restart = (
    <Button variant="quiet" block onPress={onRestart}>
      {via.kind === "email" ? t("outcome.tryAnother") : via.kind === "phone" ? t("outcome.tryAnotherNumber") : t("outcome.backToSignIn")}
    </Button>
  );

  if (outcome.kind === "no_account") {
    const canJoin = stepAvailable(outcome, "join_workspace");
    const canCreate = stepAvailable(outcome, "create_workspace");
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1}>
          {t(via.kind === "phone" ? "outcome.noAccount.titlePhone" : "outcome.noAccount.title")}
        </h1>
        <p className={styles.muted}>
          {via.kind === "email"
            ? t("outcome.noAccount.leadEmail", { email: isolate(via.email) })
            : via.kind === "phone"
              ? t("outcome.noAccount.leadPhone", { phone: isolate(via.phone) })
              : t("outcome.noAccount.leadGoogle")}
        </p>
        <h2 className={styles.optionsHeading}>{t("outcome.noAccount.choose")}</h2>
        <ul className={styles.options}>
          <WorkspaceOption
            available={canJoin}
            to="/join"
            shape="half"
            title={t("welcome.joinTitle")}
            body={t("welcome.joinBody")}
          />
          <WorkspaceOption
            available={canCreate}
            to={null}
            shape="nuqta"
            title={t("welcome.registerTitle")}
            body={t("welcome.registerBody")}
          />
        </ul>
        {restart}
      </>
    );
  }

  if (outcome.kind === "account_pending_activation") {
    const canActivate = stepAvailable(outcome, "activate_account");
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1}>
          {t("outcome.pending.title")}
        </h1>
        <p className={styles.muted}>{t("outcome.pending.lead")}</p>
        {canActivate ? (
          <Link to="/activate" className={`${buttonStyles.button} ${styles.linkButton}`} data-variant="primary" data-block>
            {t("outcome.pending.activate")}
          </Link>
        ) : (
          <Notice tone="info">{t("outcome.pending.askAdmin")}</Notice>
        )}
        {restart}
      </>
    );
  }

  const phone = via.kind === "phone";
  const title =
    outcome.kind === "account_inactive" ? "outcome.inactive.title" : phone ? "outcome.unavailable.titlePhone" : "outcome.unavailable.title";
  const lead =
    outcome.kind === "account_inactive" ? "outcome.inactive.lead" : phone ? "outcome.unavailable.leadPhone" : "outcome.unavailable.lead";
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {t(title)}
      </h1>
      <Notice tone="info">{t(lead)}</Notice>
      {restart}
    </>
  );
}

interface WorkspaceOptionProps {
  available: boolean;
  to: "/join" | null;
  shape: "half" | "nuqta";
  title: string;
  body: string;
}

/** One card in the Welcome screen's style; an unavailable one is a heading with a badge, not a link. */
function WorkspaceOption({ available, to, shape, title, body }: WorkspaceOptionProps) {
  const t = useT();
  if (available && to) {
    return (
      <li className={styles.option}>
        <span aria-hidden="true" className={styles.optionTile} data-shape={shape} />
        <div className={styles.optionText}>
          <Link to={to} className={styles.optionTitle}>
            {title}
          </Link>
          <p className={`${styles.muted} ${styles.small}`}>{body}</p>
        </div>
        <span aria-hidden="true" className={styles.optionChevron} />
      </li>
    );
  }
  return (
    <li className={styles.option} data-unavailable>
      <span aria-hidden="true" className={styles.optionTile} data-shape={shape} />
      <div className={styles.optionText}>
        <h3 className={styles.optionTitle}>{title}</h3>
        <span className={styles.badge}>{t("auth.notAvailableYet")}</span>
        <p className={`${styles.muted} ${styles.small}`}>{body}</p>
      </div>
    </li>
  );
}
