import { toAsciiDigits } from "@3asb/core";
import type { ShellMessageId } from "@3asb/i18n";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { FieldError, Form, Input, Label, TextField } from "react-aria-components";
import { useIntl } from "react-intl";
import type { OtpChallenge, OtpChannel } from "../api/onboarding";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { otpReason, useDescribeAuthError, type AuthFailure } from "./authErrors";
import styles from "./Auth.module.css";
import { isDeliveryPending, startChallengePolling, type PollingHandlers, type StatusFetcher } from "./challengePolling";
import { TextButton } from "./TextButton";

export interface CodeStepProps<Result> {
  title: string;
  intro: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  challenge: OtpChallenge;
  verify: (challengeToken: string, code: string) => Promise<Result>;
  resend: (challengeToken: string) => Promise<OtpChallenge>;
  onVerified: (result: Result) => void;
  onRestart: () => void;
  /** Show the masked destination. Off for activation, whose answer is the same for everyone. */
  showDestination?: boolean;
  /**
   * The flow's status read. Given, the step polls it while the code is on its way and
   * shows delivery progress (a WhatsApp → SMS fallback included). Left out for
   * activation, whose status never discloses progress and never changes between sends.
   */
  fetchStatus?: StatusFetcher;
}

const PENDING_BY: Record<OtpChannel, ShellMessageId> = {
  whatsapp: "auth.delivery.pendingWhatsapp",
  sms: "auth.delivery.pendingSms",
  email: "auth.delivery.pendingEmail",
};

function secondsUntil(date: Date | null, now: number): number {
  return date ? Math.max(0, Math.ceil((date.getTime() - now) / 1000)) : 0;
}

/**
 * Enter the one-time code, or ask for a new one. The code's length is not
 * documented, so only "not empty" is checked; Arabic-Indic digits are converted.
 *
 * Every time is the server's: the resend wait is resend_available_at and the
 * expiry is expires_at, always from the latest answer (start, resend or status),
 * never extended here. No countdown is shown until a usable expiry is known.
 */
export function CodeStep<Result>({
  title,
  intro,
  headingRef,
  challenge: initial,
  verify,
  resend,
  onVerified,
  onRestart,
  showDestination = true,
  fetchStatus,
}: CodeStepProps<Result>) {
  const t = useT();
  const intl = useIntl();
  const describe = useDescribeAuthError();
  const [challenge, setChallenge] = useState(initial);
  /** Bumped for each new challenge (a resend): a status answer never restarts polling. */
  const [generation, setGeneration] = useState(0);
  /** A code was submitted for this challenge: polling stops for good. */
  const [submitted, setSubmitted] = useState(false);
  const [ended, setEnded] = useState<AuthFailure | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const tracking = fetchStatus !== undefined;
  const wait = secondsUntil(challenge.resendAvailableAt, now);
  const expiresIn = secondsUntil(challenge.expiresAt, now);
  const expired = challenge.expiresAt !== null && expiresIn === 0;

  const ticking = wait > 0 || expiresIn > 0;
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  // What the polling effect reads when it starts, without restarting on every answer.
  const latest = useRef(challenge);
  const handlers = useRef<PollingHandlers | null>(null);
  useEffect(() => {
    latest.current = challenge;
    handlers.current = {
      onUpdate: (next) => {
        setChallenge(next);
        setUnreachable(false);
        setNow(Date.now());
      },
      onTerminal: (error) => {
        const message = otpReason(error) === "otp.locked" ? t("auth.otp.locked") : t("auth.otp.notFound");
        setEnded({ message, requestId: describe(error).requestId, restart: true });
      },
      onUnreachable: () => setUnreachable(true),
    };
  });

  const pollable = fetchStatus !== undefined && !submitted && ended === null;
  useEffect(() => {
    if (!fetchStatus || !pollable || !isDeliveryPending(latest.current)) return;
    return startChallengePolling(latest.current.challengeToken, fetchStatus, {
      onUpdate: (next) => handlers.current?.onUpdate(next),
      onTerminal: (error) => handlers.current?.onTerminal(error),
      onUnreachable: () => handlers.current?.onUnreachable(),
    });
  }, [generation, pollable, fetchStatus]);

  const verifying = useMutation({
    mutationFn: (code: string) => verify(challenge.challengeToken, code),
    onSuccess: onVerified,
  });
  const resending = useMutation({
    mutationFn: () => resend(challenge.challengeToken),
    onSuccess: (next) => {
      verifying.reset();
      setChallenge(next);
      latest.current = next;
      setGeneration((value) => value + 1);
      setSubmitted(false);
      setUnreachable(false);
      setNow(Date.now());
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying.isPending || ended) return;
    const code = toAsciiDigits(String(new FormData(event.currentTarget).get("code") ?? "")).replace(/\s/g, "");
    setSubmitted(true);
    verifying.mutate(code);
  };

  const failed = verifying.isError ? verifying.error : resending.isError ? resending.error : null;
  const failure = ended ?? (failed ? describe(failed) : null);
  const busy = verifying.isPending || resending.isPending;
  const deliveryFailed = tracking && challenge.deliveryFailed;
  const fellBackToSms = tracking && challenge.channel === "whatsapp" && challenge.deliveryChannel === "sms";
  const pendingChannel = tracking && isDeliveryPending(challenge) ? challenge.deliveryChannel : null;

  function clock(seconds: number): string {
    const minutes = intl.formatNumber(Math.floor(seconds / 60));
    const rest = intl.formatNumber(seconds % 60, { minimumIntegerDigits: 2 });
    return "⁦" + minutes + ":" + rest + "⁩";
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {title}
      </h1>
      <p className={styles.muted}>
        {showDestination && challenge.destinationHint ? (
          <>
            {t("auth.codeSentTo", { destination: "⁦" + challenge.destinationHint + "⁩" })}{" "}
          </>
        ) : null}
        {intro}
      </p>

      {failure ? (
        <Notice tone="error">
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
          {failure.restart ? <TextButton onPress={onRestart}>{t("auth.startOver")}</TextButton> : null}
        </Notice>
      ) : resending.isSuccess && !fellBackToSms ? (
        <Notice tone="info">{t("auth.resent")}</Notice>
      ) : null}

      {ended ? null : deliveryFailed ? (
        <Notice tone="error">{t("auth.delivery.failed")}</Notice>
      ) : (
        <>
          {fellBackToSms ? <Notice tone="info">{t("auth.delivery.smsFallback")}</Notice> : null}
          {challenge.expiresAt === null ? (
            <Notice tone="info">{t("auth.delivery.waiting")}</Notice>
          ) : expired ? (
            <p className={styles.muted}>{t("auth.otp.expired")}</p>
          ) : (
            <p className={styles.muted}>
              {pendingChannel ? <>{t(PENDING_BY[pendingChannel])} </> : null}
              {t("auth.expiresIn", { time: clock(expiresIn) })}
            </p>
          )}
          {unreachable ? <Notice tone="info">{t("auth.delivery.unreachable")}</Notice> : null}
        </>
      )}

      <Form className={styles.form} onSubmit={submit}>
        <TextField name="code" isRequired isDisabled={busy || ended !== null} className={styles.field}>
          <Label className={styles.label}>{t("auth.code")}</Label>
          <Input
            className={`${styles.input} ${styles.codeInput} figures`}
            dir="ltr"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
          />
          <FieldError className={styles.error}>{t("auth.codeRequired")}</FieldError>
        </TextField>
        <Button type="submit" block isDisabled={ended !== null}>
          {verifying.isPending ? t("auth.verifying") : t("auth.verify")}
        </Button>
        <p role="status" className="visually-hidden">
          {busy ? (verifying.isPending ? t("auth.verifying") : t("auth.sending")) : ""}
        </p>
      </Form>

      <div className={styles.links}>
        {ended ? null : wait > 0 ? (
          <p className={styles.muted}>{t("auth.resendIn", { seconds: wait })}</p>
        ) : (
          <TextButton onPress={() => resending.mutate()} isDisabled={busy}>
            {resending.isPending ? t("auth.sending") : t("auth.resend")}
          </TextButton>
        )}
        <TextButton onPress={onRestart}>{t("auth.startOver")}</TextButton>
      </div>
    </>
  );
}
