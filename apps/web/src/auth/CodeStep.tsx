import { toAsciiDigits } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type RefObject } from "react";
import { FieldError, Form, Input, Label, TextField } from "react-aria-components";
import type { OtpChallenge } from "../api/onboarding";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { useDescribeAuthError } from "./authErrors";
import styles from "./Auth.module.css";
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
}

function secondsUntil(date: Date | null, now: number): number {
  return date ? Math.max(0, Math.ceil((date.getTime() - now) / 1000)) : 0;
}

/**
 * Enter the one-time code, or ask for a new one. The code's length is not
 * documented, so only "not empty" is checked; Arabic-Indic digits are converted.
 * The resend wait comes from resend_available_at; Work Pulse enforces it anyway.
 */
export function CodeStep<Result>({ title, intro, headingRef, challenge: initial, verify, resend, onVerified, onRestart, showDestination = true }: CodeStepProps<Result>) {
  const t = useT();
  const describe = useDescribeAuthError();
  const [challenge, setChallenge] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const wait = secondsUntil(challenge.resendAvailableAt, now);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [wait]);

  const verifying = useMutation({
    mutationFn: (code: string) => verify(challenge.challengeToken, code),
    onSuccess: onVerified,
  });
  const resending = useMutation({
    mutationFn: () => resend(challenge.challengeToken),
    onSuccess: (next) => {
      verifying.reset();
      setChallenge(next);
      setNow(Date.now());
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifying.isPending) return;
    const code = toAsciiDigits(String(new FormData(event.currentTarget).get("code") ?? "")).replace(/\s/g, "");
    verifying.mutate(code);
  };

  const failed = verifying.isError ? verifying.error : resending.isError ? resending.error : null;
  const failure = failed ? describe(failed) : null;
  const busy = verifying.isPending || resending.isPending;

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
      ) : resending.isSuccess ? (
        <Notice tone="info">{t("auth.resent")}</Notice>
      ) : null}

      <Form className={styles.form} onSubmit={submit}>
        <TextField name="code" isRequired isDisabled={busy} className={styles.field}>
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
        <Button type="submit" block>
          {verifying.isPending ? t("auth.verifying") : t("auth.verify")}
        </Button>
        <p role="status" className="visually-hidden">
          {busy ? (verifying.isPending ? t("auth.verifying") : t("auth.sending")) : ""}
        </p>
      </Form>

      <div className={styles.links}>
        {wait > 0 ? (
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
