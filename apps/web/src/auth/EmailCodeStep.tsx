import type { MeContext } from "@3asb/api";
import { isApiError } from "@3asb/core";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Form } from "react-aria-components";
import { useIntl } from "react-intl";
import { csrf } from "../api/client";
import { resendEmailSignInCode, signInWithEmailCode } from "../api/emailSignIn";
import type { OtpChallenge } from "../api/onboarding";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { accountOutcome, type AccountOutcome } from "./accountOutcome";
import { otpReason, useDescribeAuthError } from "./authErrors";
import styles from "./Auth.module.css";
import { OtpInput } from "./OtpInput";
import { TextButton } from "./TextButton";

/** Work Pulse's sign-in codes are 6 digits (Policy::CODE_LENGTH). */
export const EMAIL_CODE_LENGTH = 6;

export interface EmailCodeStepProps {
  /** The address as typed, shown back to the user (the request step never says whether it has an account). */
  email: string;
  challenge: OtpChallenge;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onSignedIn: (me: MeContext) => void;
  /** A valid code, but no session: the account outcome to show instead. */
  onOutcome: (outcome: AccountOutcome) => void;
  /** Change the email, or start again after the challenge ended. */
  onRestart: () => void;
}

interface Failure {
  message: string;
  requestId: string | null;
  /** This challenge cannot go on: only starting again helps. */
  restart: boolean;
}

function secondsUntil(date: Date | null, now: number): number {
  return date ? Math.max(0, Math.ceil((date.getTime() - now) / 1000)) : 0;
}

/**
 * Enter the 6-digit email code, or ask for a new one.
 *
 * Every limit is the server's: the resend wait is `resend_available_at` (60, 120,
 * 300 s), resends left is `resends_remaining`, expiry is `expires_at`, and a 429
 * otp.cooldown moves the wait to its Retry-After. The screen only displays them;
 * Work Pulse enforces them anyway.
 *
 * The code is local state, never a TanStack mutation (whose variables stay in the
 * cache) and never stored or logged. One verification at a time; a full code is
 * sent once, so a wrong code is not resubmitted by a re-render. A late answer from
 * an older attempt (after Change email or a resend) is ignored.
 */
export function EmailCodeStep({ email, challenge: initial, headingRef, onSignedIn, onOutcome, onRestart }: EmailCodeStepProps) {
  const t = useT();
  const intl = useIntl();
  const describe = useDescribeAuthError();

  const [challenge, setChallenge] = useState(initial);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"verifying" | "resending" | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const inFlight = useRef(false);
  const attempt = useRef(0);
  /** The last full code sent, so the same wrong code is not sent again by itself. */
  const lastSent = useRef<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Answers that arrive after this step is gone (Change email, signed in) are dropped.
  useEffect(
    () => () => {
      attempt.current += 1;
    },
    [],
  );

  const expiresIn = secondsUntil(challenge.expiresAt, now);
  const expired = challenge.expiresAt !== null && expiresIn === 0;
  const resendWait = secondsUntil(challenge.resendAvailableAt, now);
  const noResendsLeft = challenge.resendsRemaining === 0;

  const ticking = expiresIn > 0 || resendWait > 0;
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  function clock(seconds: number): string {
    const minutes = intl.formatNumber(Math.floor(seconds / 60));
    const rest = intl.formatNumber(seconds % 60, { minimumIntegerDigits: 2 });
    return "⁦" + minutes + ":" + rest + "⁩";
  }

  function explain(error: unknown): Failure {
    const reason = otpReason(error);
    if (reason === "otp.channel_unavailable") {
      return { message: t("emailCode.channelUnavailable"), requestId: isApiError(error) ? error.requestId : null, restart: false };
    }
    // On these steps a 403 is the CSRF refusal (a stale token after another tab signed in or out).
    if (isApiError(error) && error.code === "forbidden") {
      return { message: t("signIn.sessionChanged"), requestId: error.requestId, restart: false };
    }
    return describe(error);
  }

  async function verify(value: string) {
    if (inFlight.current) return; // one verification at a time: a code is single use
    inFlight.current = true;
    lastSent.current = value;
    const current = ++attempt.current;
    setBusy("verifying");
    setFailure(null);
    setFieldError(null);
    setResent(false);
    try {
      const me = await signInWithEmailCode(challenge.challengeToken, value);
      if (current !== attempt.current) return;
      setCode("");
      onSignedIn(me);
    } catch (error) {
      if (current !== attempt.current) return;
      const outcome = accountOutcome(error);
      if (outcome) {
        setCode("");
        onOutcome(outcome);
        return;
      }
      if (isApiError(error) && error.code === "forbidden") csrf.clear();
      const reason = otpReason(error);
      if (reason === "otp.invalid") {
        setCode("");
        setFieldError(t("auth.otp.invalid"));
        lastSent.current = null;
        window.setTimeout(() => input.current?.focus(), 0);
      } else {
        setFailure(explain(error));
      }
    } finally {
      if (current === attempt.current) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  }

  async function resend() {
    if (inFlight.current || resendWait > 0 || noResendsLeft) return;
    inFlight.current = true;
    const current = ++attempt.current;
    setBusy("resending");
    setFailure(null);
    setFieldError(null);
    setResent(false);
    try {
      const next = await resendEmailSignInCode(challenge.challengeToken);
      if (current !== attempt.current) return;
      setChallenge(next);
      setCode("");
      lastSent.current = null;
      setResent(true);
      setNow(Date.now());
    } catch (error) {
      if (current !== attempt.current) return;
      if (isApiError(error) && error.code === "forbidden") csrf.clear();
      // The server's cooldown is the truth: show its wait rather than a guess.
      if (otpReason(error) === "otp.cooldown" && isApiError(error) && error.retryAfterSeconds) {
        const at = new Date(Date.now() + error.retryAfterSeconds * 1000);
        setChallenge((previous) => ({ ...previous, resendAvailableAt: at }));
        setNow(Date.now());
      } else {
        setFailure(explain(error));
      }
    } finally {
      if (current === attempt.current) {
        inFlight.current = false;
        setBusy(null);
      }
    }
  }

  const change = (value: string) => {
    setCode(value);
    setFieldError(null);
    // A complete code (typed, pasted or filled in by the browser) is sent at once, but only once.
    if (value.length === EMAIL_CODE_LENGTH && value !== lastSent.current && !expired) void verify(value);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    if (code.length === 0) return setFieldError(t("emailCode.required"));
    if (code.length < EMAIL_CODE_LENGTH) return setFieldError(t("emailCode.incomplete"));
    void verify(code);
  };

  const restartNeeded = failure?.restart ?? false;

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("emailCode.title")}
      </h1>
      <p className={styles.muted}>
        {t("emailCode.sentTo", { email: "⁦" + email + "⁩" })} {t("emailCode.lead")}
      </p>

      <div className={styles.identity}>
        <p className={styles.identityText}>
          <span className={`${styles.identityValue}`} dir="ltr">
            {email}
          </span>
        </p>
        <TextButton onPress={onRestart} aria-label={t("emailCode.changeEmailLabel", { email })}>
          {t("signIn.change")}
        </TextButton>
      </div>

      {failure ? (
        <Notice tone="error">
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
          {failure.restart ? <TextButton onPress={onRestart}>{t("auth.startOver")}</TextButton> : null}
        </Notice>
      ) : challenge.deliveryFailed ? (
        <Notice tone="error">{t("emailCode.deliveryFailed")}</Notice>
      ) : expired ? (
        <Notice tone="info">{t("auth.otp.expired")}</Notice>
      ) : resent ? (
        <Notice tone="info">{t("emailCode.resent")}</Notice>
      ) : null}

      <Form className={styles.form} onSubmit={submit} validationBehavior="aria">
        <OtpInput
          label={t("emailCode.label")}
          value={code}
          onChange={change}
          length={EMAIL_CODE_LENGTH}
          isInvalid={fieldError !== null}
          errorMessage={fieldError ?? undefined}
          isDisabled={busy !== null || restartNeeded}
          inputRef={input}
        />
        {/* Not isDisabled while busy: verify() ignores presses until the answer, and the label says why. */}
        <Button type="submit" block data-busy={busy === "verifying" || undefined}>
          {busy === "verifying" ? t("emailCode.submitting") : t("emailCode.submit")}
        </Button>
        <p role="status" className="visually-hidden">
          {busy === "verifying" ? t("emailCode.submitting") : busy === "resending" ? t("auth.sending") : ""}
        </p>
      </Form>

      <div className={`${styles.codeMeta} ${styles.small}`}>
        {challenge.expiresAt && !expired ? (
          <p className={styles.muted}>{t("emailCode.expiresIn", { time: clock(expiresIn) })}</p>
        ) : null}
        {noResendsLeft ? (
          <p className={styles.muted}>{t("emailCode.noResendsLeft")}</p>
        ) : resendWait > 0 ? (
          <p className={styles.muted}>{t("emailCode.resendIn", { time: clock(resendWait) })}</p>
        ) : (
          <div>
            <TextButton onPress={() => void resend()} isDisabled={busy !== null || restartNeeded}>
              {busy === "resending" ? t("auth.sending") : t("emailCode.resend")}
            </TextButton>
          </div>
        )}
        {challenge.resendsRemaining !== null && !noResendsLeft ? (
          <p className={styles.muted}>{t("emailCode.resendsLeft", { count: challenge.resendsRemaining })}</p>
        ) : null}
      </div>
    </>
  );
}
