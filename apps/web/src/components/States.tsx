import { isApiError, type ApiErrorCode } from "@3asb/core";
import { errorMessage } from "@3asb/i18n";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { NetworkError } from "../api/client";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { Button } from "./Button";
import { Icon } from "./Icon";
import styles from "./States.module.css";

/** A polite status while something loads. Text only: nothing animates for show (motion.md). */
export function LoadingState() {
  const t = useT();
  return (
    <div className={styles.state} role="status">
      <p className={styles.muted}>{t("app.loading")}</p>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <section className={styles.state} aria-label={title}>
      <h2>{title}</h2>
      {children ? <div className={styles.muted}>{children}</div> : null}
      {action ? <div className={styles.actions}>{action}</div> : null}
    </section>
  );
}

/** Retrying makes sense for these; for the others the same request would fail the same way. */
const RETRYABLE: ReadonlySet<ApiErrorCode> = new Set(["internal_error", "rate_limited", "conflict", "service_unavailable"]);

export interface ErrorDescription {
  message: string;
  requestId: string | null;
  retryAfterSeconds: number | null;
  retryable: boolean;
}

/** Turns any thrown value into the UI's own words: translated by code, never the raw server text (FD-16). */
export function useDescribeError(): (error: unknown) => ErrorDescription {
  const { locale } = useLocale();
  const t = useT();
  return (error) => {
    if (error instanceof NetworkError) {
      return { message: t("error.offline"), requestId: null, retryAfterSeconds: null, retryable: true };
    }
    if (isApiError(error)) {
      return {
        message: errorMessage(locale, error.code),
        requestId: error.requestId,
        retryAfterSeconds: error.retryAfterSeconds,
        retryable: RETRYABLE.has(error.code),
      };
    }
    return { message: errorMessage(locale, "internal_error"), requestId: null, retryAfterSeconds: null, retryable: true };
  };
}

/** The reference users can quote to support: the server's request_id (architecture §5.3). */
export function ErrorReference({ requestId }: { requestId: string | null }) {
  if (!requestId) return null;
  return (
    <p className={styles.reference}>
      <FormattedMessage
        id="error.reference"
        values={{
          // An isolated left-to-right run, so the id reads correctly inside Arabic text.
          id: (
            <span className="figures" dir="ltr">
              {requestId}
            </span>
          ),
        }}
      />
    </p>
  );
}

export interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  /** Heading level 1 when the error replaces a whole page. */
  asPage?: boolean;
}

/** A failed load: icon and word together (never colour alone), the reason, the reference, and a way on. */
export function ErrorState({ error, onRetry, asPage = false }: ErrorStateProps) {
  const t = useT();
  const describe = useDescribeError();
  const { message, requestId, retryAfterSeconds, retryable } = describe(error);
  const titleId = useId();
  const Heading = asPage ? "h1" : "h2";
  return (
    <section className={styles.state} aria-labelledby={titleId}>
      <Heading id={titleId} className={styles.errorTitle}>
        <Icon name="attention" />
        {t("error.title")}
      </Heading>
      <p>{message}</p>
      {retryAfterSeconds ? <p>{t("error.retryIn", { seconds: retryAfterSeconds })}</p> : null}
      <ErrorReference requestId={requestId} />
      <div className={styles.actions}>
        {retryable && onRetry ? <Button onPress={onRetry}>{t("error.retry")}</Button> : null}
        <Link to="/" className={styles.link}>
          {t("error.goHome")}
        </Link>
      </div>
    </section>
  );
}

export interface NoticeProps {
  tone: "info" | "error";
  children: ReactNode;
}

/**
 * An inline message. Errors are announced as alerts; information as a polite status.
 * The error tone carries the attention icon so colour is never the only signal.
 */
export function Notice({ tone, children }: NoticeProps) {
  return (
    <div className={styles.notice} data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {tone === "error" ? <Icon name="attention" /> : null}
      <div className={styles.noticeBody}>{children}</div>
    </div>
  );
}
