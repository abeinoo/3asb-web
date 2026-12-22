import type { MeContext } from "@3asb/api";
import { isApiError } from "@3asb/core";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Form } from "react-aria-components";
import { useIntl } from "react-intl";
import type { OtpChallenge } from "../api/onboarding";
import { resendPhoneSignInCode, signInWithPhoneCode } from "../api/phoneSignIn";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { accountOutcome, type AccountOutcome } from "./accountOutcome";
import { otpReason, useDescribeAuthError } from "./authErrors";
import styles from "./Auth.module.css";
import { OtpInput } from "./OtpInput";
import { TextButton } from "./TextButton";

/** Work Pulse's sign-in codes are 6 digits (Policy::CODE_LENGTH). */
export const PHONE_CODE_LENGTH = 6;

export interface PhoneCodeStepProps {
  /** The number as sent (E.164), shown back to the user; the start never says whether it has an account. */
  phone: string;
  challenge: OtpChallenge;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onSignedIn: (me: MeContext) => void;
  /**
   * After a VALID code that signed nobody in: what Work Pulse says about the proven
   * number (no account → join or create a workspace; inactive; pending; unavailable).
   * Never before a valid code, and no session or realm exists then.
   */
  onOutcome: (outcome: AccountOutcome) => void;
  /** Change the number, or start again after the challenge ended. */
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
 * Enter the 6-digit code sent to a mobile number, or ask for a new one (FD-45, FD-47).
 *
 * The same screen for every number: until a valid code, Work Pulse answers a number
 * with an account exactly like one without (phone_otp_sign_in.md §2.12, which
 * superseded CG-011-D1), so this step says only "if it can receive codes", never
 * "delivered", "failed" or "by SMS instead". It reads no delivery fields and polls
 * nothing. A wrong or expired code reads as the server says (otp.invalid and so on).
 * Only after a valid code does the answer depend on the account: a session
 * (onSignedIn) or an account outcome (onOutcome).
 *
 * Every limit is the server's: resend wait (`resend_available_at`), resends left,
 * expiry, and a 429 otp.cooldown's Retry-After. The code is local state only: never
 * stored, logged, put in the address or in a TanStack cache. One verification at a
 * time; a full code is sent once; late answers from an older attempt are dropped.
 */
export function PhoneCodeStep({ phone, challenge: initial, headingRef, onSignedIn, onOutcome, onRestart }: PhoneCodeStepProps) {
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

  // Answers that arrive after this step is gone (Change number, signed in) are dropped.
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
    if (otpReason(error) === "otp.channel_unavailable") {
      return { message: t("phoneCode.channelUnavailable"), requestId: isApiError(error) ? error.requestId : null, restart: false };
    }
    // Here a 403 is the Origin refusal: this page is not on the origin Work Pulse trusts.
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
      const me = await signInWithPhoneCode(challenge.challengeToken, value);
      if (current !== attempt.current) return;
      setCode("");
      onSignedIn(me);
    } catch (error) {
      if (current !== attempt.current) return;
      // The code was valid and is spent; nobody was signed in and the realm is untouched.
      const outcome = accountOutcome(error);
      if (outcome) {
        setCode("");
        onOutcome(outcome);
        return;
      }
      if (otpReason(error) === "otp.invalid") {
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
      const next = await resendPhoneSignInCode(challenge.challengeToken);
      if (current !== attempt.current) return;
      setChallenge(next);
      setCode("");
      lastSent.current = null;
      setResent(true);
      setNow(Date.now());
    } catch (error) {
      if (current !== attempt.current) return;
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
    // A complete code (typed, pasted or filled in from the SMS) is sent at once, but only once.
    if (value.length === PHONE_CODE_LENGTH && value !== lastSent.current && !expired) void verify(value);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    if (code.length === 0) return setFieldError(t("emailCode.required"));
    if (code.length < PHONE_CODE_LENGTH) return setFieldError(t("emailCode.incomplete"));
    void verify(code);
  };

  const restartNeeded = failure?.restart ?? false;

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("phoneCode.title")}
      </h1>
      <p className={styles.muted}>
        {t("phoneCode.sentTo", { phone: "⁦" + phone + "⁩" })} {t("phoneCode.lead")}
      </p>

      <div className={styles.identity}>
        <p className={styles.identityText}>
          <span className={`${styles.identityValue} figures`} dir="ltr">
            {phone}
          </span>
        </p>
        <TextButton onPress={onRestart} aria-label={t("phoneCode.changeNumberLabel", { phone })}>
          {t("signIn.change")}
        </TextButton>
      </div>

      {failure ? (
        <Notice tone="error">
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
          {failure.restart ? <TextButton onPress={onRestart}>{t("auth.startOver")}</TextButton> : null}
        </Notice>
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
          length={PHONE_CODE_LENGTH}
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
