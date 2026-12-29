import type { MeContext } from "@3asb/api";
import { composePhoneLogin, DEFAULT_DIAL_REGION, isApiError } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { Form } from "react-aria-components";
import { csrf } from "../api/client";
import { startEmailSignIn } from "../api/emailSignIn";
import type { OtpChallenge } from "../api/onboarding";
import { startPhoneSignIn } from "../api/phoneSignIn";
import { signIn } from "../api/session";
import type { AccountOutcome } from "../auth/accountOutcome";
import { AccountOutcomeStep, type OutcomeVia } from "../auth/AccountOutcomeStep";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { otpReason, useDescribeAuthError } from "../auth/authErrors";
import { EmailCodeStep } from "../auth/EmailCodeStep";
import { EmailField } from "../auth/EmailField";
import { GoogleSignIn } from "../auth/GoogleSignIn";
import { PasswordField } from "../auth/PasswordField";
import { PhoneCodeStep } from "../auth/PhoneCodeStep";
import { PhoneField } from "../auth/PhoneField";
import { TextButton } from "../auth/TextButton";
import { useStepFocus } from "../auth/useStepFocus";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { ErrorReference, Notice, useDescribeError } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { useSessionLifecycle } from "../session/lifecycle";
import type { SignInReason, SignInSearch, SignInStep } from "../session/redirect";

const route = getRouteApi("/sign-in");

const REASON_MESSAGE = {
  expired: "signIn.sessionEnded",
  "signed-out": "signIn.signedOut",
  "signed-out-elsewhere": "signIn.sessionEnded",
} as const satisfies Record<SignInReason, string>;

/**
 * Set when Work Pulse answers 404 to the code request (email sign-in switched
 * off on this server), for the page's life, so "Continue with email" goes
 * straight to the password fallback instead of a path that cannot work. Memory only.
 */
let emailCodeOffOnThisServer = false;
/** Test seam. */
export function resetEmailCodeAvailability(): void {
  emailCodeOffOnThisServer = false;
}

/**
 * TEMPORARY rollout compatibility (FD-46 point 5, owner-approved 2026-12-22): set only
 * when Work Pulse answers 404 to the phone code request (phone sign-in not offered on
 * this server), for the page's life. The mobile number then leads to the existing
 * password step (FD-37). Any other answer never leads to a password. Remove this, and
 * the onPhoneCode `off` callback, once phone sign-in is offered in Production: the
 * phone path is then code only (FD-44). Memory only. Tests: phoneSignIn.test.tsx,
 * "the temporary password fallback".
 */
let phoneCodeOffOnThisServer = false;
/** Test seam. */
export function resetPhoneCodeAvailability(): void {
  phoneCodeOffOnThisServer = false;
}

/** A phone sign-in in progress: the number as sent and its challenge. Memory only. */
interface PhoneAttempt {
  phone: string;
  challenge: OtpChallenge;
}

/** The attempt in progress. Memory only, never in the address or in storage. */
interface Attempt {
  email: string;
  challenge: OtpChallenge | null;
  outcome: { outcome: AccountOutcome; via: OutcomeVia } | null;
}

const NO_ATTEMPT: Attempt = { email: "", challenge: null, outcome: null };

/** The same search with `step` replaced (or removed). */
function withStep(search: SignInSearch, step: SignInStep | undefined): SignInSearch {
  const next: SignInSearch = { ...search };
  delete next.step;
  if (step) next.step = step;
  return next;
}

/**
 * Sign-in, mobile first (2026-12-19):
 *
 * 1. Mobile number (the first screen, no ?step): a one-time code by WhatsApp or SMS
 *    (?step=phone-code, POST /auth/phone_otp…/session), code only, no password
 *    (FD-44, FD-45, FD-47). The request step answers the same for every number, and so
 *    does this screen. Only after a valid code: the existing account's session, or the
 *    outcome (no account → /welcome, FD-50). The single entry point for everyone (FD-51): no separate
 *    "Get started" link; who has no account learns it only after a valid code. Where Work Pulse does not offer it (404, the default), the number
 *    leads to the password instead, the flow 3asb had before (FD-37).
 * 2. Continue with email (?step=email → code): a one-time code
 *    (POST /auth/email_otp…/session). The request step answers the same for every
 *    address, and so does this screen: "If {email} can be used to sign in, we've
 *    sent a code". Only after a valid code can Work Pulse say there is no account
 *    (→ /welcome, FD-51; the other outcomes on the outcome step).
 * 3. Continue with Google (shown when this build has a client ID): Work Pulse
 *    signs in, or links a first sign-in by its own rules; no code follows.
 * 4. Password with an email address (?step=password): no link to it from the email
 *    step (removed 2026-12-19); reached by its address, or when Work Pulse answers 404
 *    to the code request. Deprecated, kept until every employee can use 2 or 3.
 *
 * The step is in the address (?step=) so Back works; the email, challenge and
 * outcome are memory only and cleared when their step is left.
 */
export function SignInScreen() {
  const t = useT();
  const lifecycle = useSessionLifecycle();
  const search = route.useSearch();
  const navigate = useNavigate({ from: "/sign-in" });
  useDocumentTitle(t("signIn.title"));

  const [attempt, setAttempt] = useState<Attempt>(NO_ATTEMPT);
  const [phoneAttempt, setPhoneAttempt] = useState<PhoneAttempt | null>(null);
  const [passwordLogin, setPasswordLogin] = useState<{ email: string; emailOff: boolean }>({ email: "", emailOff: false });

  // The step the address asks for, if its state exists; otherwise the step that starts it.
  const step: SignInStep | "mobile" =
    search.step === "phone-code"
      ? phoneAttempt
        ? "phone-code"
        : "mobile"
      : search.step === "code"
      ? attempt.challenge
        ? "code"
        : "email"
      : search.step === "outcome"
        ? attempt.outcome
          ? "outcome"
          : "mobile"
        : search.step === "email"
          ? emailCodeOffOnThisServer
            ? "password"
            : "email"
          : search.step === "password"
            ? "password"
            : "mobile";
  const heading = useStepFocus(step);

  // When the address leaves the code or outcome step by any route (Back included), the
  // challenge and outcome are forgotten. Keyed on the address's step, not on the derived
  // one, so a challenge that has just arrived is not dropped before its step is shown.
  const [addressStep, setAddressStep] = useState(search.step);
  if (search.step !== addressStep) {
    setAddressStep(search.step);
    if (search.step !== "phone-code" && phoneAttempt) setPhoneAttempt(null);
    if (search.step !== "code" && search.step !== "outcome" && (attempt.challenge || attempt.outcome)) {
      setAttempt({ ...NO_ATTEMPT, email: attempt.email });
    } else if (search.step === "outcome" && attempt.challenge) {
      setAttempt({ ...attempt, challenge: null }); // the code is spent: nothing of it is kept
    }
  }

  // A reload, or Forward after Back, onto a step whose state is gone: tidy the address.
  useEffect(() => {
    if (search.step === "code" && step !== "code") {
      void navigate({ search: (previous) => withStep(previous, "email"), replace: true });
    } else if (search.step === "phone-code" && step !== "phone-code") {
      void navigate({ search: (previous) => withStep(previous, undefined), replace: true });
    } else if (search.step === "outcome" && step !== "outcome") {
      void navigate({ search: (previous) => withStep(previous, undefined), replace: true });
    }
  }, [search.step, step, navigate]);

  const go = (next: SignInStep | undefined, replace = false) =>
    navigate({ search: (previous) => withStep(previous, next), replace });

  // The screen unmounts as the app opens, taking the attempt with it. Clearing it here first
  // would make this render show a stale ?step=code and tidy the address, cancelling the redirect.
  const signedIn = (me: MeContext) => void lifecycle.signedIn(me, search.redirect);

  const showOutcome = (outcome: AccountOutcome, via: OutcomeVia) => {
    // The challenge goes once the address shows the outcome (above), never before: until then
    // this render still shows ?step=code, which needs it.
    setAttempt((current) => ({ ...current, outcome: { outcome, via } }));
    // The spent code step (email or phone) is replaced, so Back does not return to it.
    void go("outcome", step === "code" || step === "phone-code");
  };

  // After Google or a phone code, back to the first screen; after an email code, back to the email step.
  // Only the address changes here: leaving the code or outcome step forgets them (above).
  // Clearing them first would let the tidy-up below send this render to the first screen.
  // With no outcome yet ("Change email" on the email code step) it is the email step as well.
  const restart = () => void go(attempt.outcome && attempt.outcome.via.kind !== "email" ? undefined : "email", true);

  const continueWithEmail = () => {
    if (emailCodeOffOnThisServer) {
      setPasswordLogin({ email: attempt.email.trim(), emailOff: true });
      void go("password");
    } else {
      void go("email");
    }
  };

  return (
    <AuthLayout>
      {step === "mobile" ? (
        <PasswordSignIn
          key="mobile"
          entry
          headingRef={heading}
          initialEmail=""
          emailOff={false}
          reason={search.reason}
          onSignedIn={signedIn}
          onUseEmailCode={null}
          onPhoneCode={
            phoneCodeOffOnThisServer
              ? null
              : {
                  sent: (phone, challenge) => {
                    setPhoneAttempt({ phone, challenge });
                    void go("phone-code");
                  },
                  off: () => {
                    phoneCodeOffOnThisServer = true;
                  },
                }
          }
          alternatives={
            <SignInAlternatives
              label={t("signIn.emailSubmit")}
              onPress={continueWithEmail}
              redirect={search.redirect}
              onGoogleOutcome={(outcome) => showOutcome(outcome, { kind: "google" })}
            />
          }
        />
      ) : step === "email" ? (
        <EmailStep
          key="email"
          headingRef={heading}
          email={attempt.email}
          onEmailChange={(email) => setAttempt((current) => ({ ...current, email }))}
          onCodeSent={(email, challenge) => {
            setAttempt({ email, challenge, outcome: null });
            void go("code");
          }}
          onEmailOff={(email) => {
            emailCodeOffOnThisServer = true;
            setPasswordLogin({ email, emailOff: true });
            void go("password", true);
          }}
          alternatives={
            <SignInAlternatives
              label={t("signIn.withPhone")}
              onPress={() => void go(undefined)}
              redirect={search.redirect}
              onGoogleOutcome={(outcome) => showOutcome(outcome, { kind: "google" })}
            />
          }
        />
      ) : step === "phone-code" && phoneAttempt ? (
        <PhoneCodeStep
          key={phoneAttempt.challenge.challengeToken}
          phone={phoneAttempt.phone}
          challenge={phoneAttempt.challenge}
          headingRef={heading}
          onSignedIn={signedIn}
          onOutcome={(outcome) =>
            // A proven number with no account goes to Get Started (FD-50); the other outcomes stay here.
            outcome.kind === "no_account"
              ? void navigate({ to: "/welcome", replace: true })
              : showOutcome(outcome, { kind: "phone", phone: phoneAttempt.phone })
          }
          onRestart={() => void go(undefined, true)}
        />
      ) : step === "code" && attempt.challenge ? (
        <EmailCodeStep
          key={attempt.challenge.challengeToken}
          email={attempt.email.trim()}
          challenge={attempt.challenge}
          headingRef={heading}
          onSignedIn={signedIn}
          onOutcome={(outcome) =>
            // A proven address with no account goes to Get Started, as a proven number does (FD-51).
            outcome.kind === "no_account"
              ? void navigate({ to: "/welcome", replace: true })
              : showOutcome(outcome, { kind: "email", email: attempt.email.trim() })
          }
          onRestart={restart}
        />
      ) : step === "outcome" && attempt.outcome ? (
        <AccountOutcomeStep
          outcome={attempt.outcome.outcome}
          via={attempt.outcome.via}
          headingRef={heading}
          onRestart={restart}
        />
      ) : (
        <PasswordSignIn
          key="password"
          headingRef={heading}
          initialEmail={passwordLogin.email}
          emailOff={passwordLogin.emailOff || emailCodeOffOnThisServer}
          reason={undefined}
          onSignedIn={signedIn}
          onUseEmailCode={emailCodeOffOnThisServer ? null : () => void go("email")}
        />
      )}
      {/* Public legal pages (FD-52), on every sign-in step: readable before signing in. */}
      <nav aria-label={t("signIn.legalLinks")} className={styles.legalLinks}>
        <Link to="/privacy-policy" className={styles.textLink}>
          {t("signIn.privacyPolicy")}
        </Link>
        <Link to="/data-deletion" className={styles.textLink}>
          {t("signIn.dataDeletion")}
        </Link>
      </nav>
    </AuthLayout>
  );
}

// --- The other ways in, the same on both entry screens ---

interface SignInAlternativesProps {
  /** The other method: "Continue with email" on the mobile screen, "Continue with mobile number" on the email one. */
  label: string;
  onPress: () => void;
  redirect: string | undefined;
  onGoogleOutcome: (outcome: AccountOutcome) => void;
}

/**
 * "or", then two full-width secondary buttons, stacked: the other method, then Google.
 * Either one is enough. Google renders nothing without a client ID.
 */
function SignInAlternatives({ label, onPress, redirect, onGoogleOutcome }: SignInAlternativesProps) {
  const t = useT();
  return (
    <>
      <p className={styles.or}>{t("auth.or")}</p>
      <div className={styles.alternatives}>
        <Button variant="quiet" block onPress={onPress}>
          {label}
        </Button>
        <GoogleSignIn redirect={redirect} onOutcome={onGoogleOutcome} />
      </div>
    </>
  );
}

// --- Continue with email: the address ---

interface EmailStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  email: string;
  onEmailChange: (email: string) => void;
  onCodeSent: (email: string, challenge: OtpChallenge) => void;
  onEmailOff: (email: string) => void;
  /** "or", then the other ways in (SignInAlternatives). */
  alternatives: ReactNode;
}

/**
 * The address is sent to Work Pulse, which sends a code to it whether or not an
 * account uses it. Nothing on this step depends on that: success always moves to
 * the code step with the same words.
 */
function EmailStep({ headingRef, email, onEmailChange, onCodeSent, onEmailOff, alternatives }: EmailStepProps) {
  const t = useT();
  const describe = useDescribeAuthError();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; requestId: string | null } | null>(null);
  // Set on every mount, not only at creation: StrictMode (development) mounts, unmounts and
  // mounts again, and an answer must not be dropped because of that rehearsal.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = email.trim();
    if (sending || !address) return; // one request at a time: each one sends an email
    setSending(true);
    setFailure(null);
    try {
      const challenge = await startEmailSignIn(address);
      if (live.current) onCodeSent(address, challenge);
    } catch (error) {
      if (!live.current) return;
      if (isApiError(error) && error.code === "not_found") return onEmailOff(address);
      if (isApiError(error) && error.code === "forbidden") {
        csrf.clear();
        setFailure({ message: t("signIn.sessionChanged"), requestId: error.requestId });
      } else if (otpReason(error) === "otp.channel_unavailable") {
        setFailure({ message: t("emailCode.channelUnavailable"), requestId: isApiError(error) ? error.requestId : null });
      } else {
        const described = describe(error);
        setFailure({ message: described.message, requestId: described.requestId });
      }
    } finally {
      if (live.current) setSending(false);
    }
  };

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("signIn.heading")}
      </h1>
      <p className={styles.muted}>{t("signIn.emailIntro")}</p>

      {failure ? (
        <Notice tone="error">
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
        </Notice>
      ) : null}

      <Form className={styles.form} onSubmit={(event) => void submit(event)} aria-label={t("signIn.title")}>
        <EmailField value={email} onChange={onEmailChange} autoComplete="email" />
        {/* Not isDisabled while sending: submit() ignores presses until the answer, and the label says why. */}
        <Button type="submit" block data-busy={sending || undefined}>
          {sending ? t("signIn.sendingCode") : t("signIn.continue")}
          {sending ? null : (
            <span className={styles.buttonEnd}>
              <Icon name="arrowNext" size="sm" />
            </span>
          )}
        </Button>
        <p role="status" className="visually-hidden">
          {sending ? t("signIn.sendingCode") : ""}
        </p>
      </Form>

      {alternatives}
    </>
  );
}

// --- Mobile number (the first screen), and the password fallback ---

type PasswordStep = "identify" | "password" | "forgot";

interface PasswordSignInProps {
  /** The first screen: mobile number only, the other ways to sign in below it. */
  entry?: boolean;
  /** Shown under Continue on the first screen, in place of the email/mobile switch. */
  alternatives?: ReactNode;
  headingRef: RefObject<HTMLHeadingElement | null>;
  initialEmail: string;
  /** Email sign-in answered 404: say so, and do not offer to go back to it. */
  emailOff: boolean;
  reason: SignInReason | undefined;
  onSignedIn: (me: MeContext) => void;
  /** Back to email sign-in; null when it is off on this server. */
  onUseEmailCode: (() => void) | null;
  /**
   * First screen only: the mobile number asks for a one-time code instead of going to
   * the password. `off` is called when Work Pulse does not offer it (404); the number
   * then goes on to the password. Null where the code is not used.
   */
  onPhoneCode?: { sent: (phone: string, challenge: OtpChallenge) => void; off: () => void } | null;
}

/**
 * Password sign-in, unchanged in behaviour: who (mobile number, or email), then
 * the password. Enumeration-safe by construction: "Continue" sends nothing, and a
 * failed sign-in reads the same for a wrong password, an unknown login and an
 * inactive account, as the API's single 401 does.
 *
 * Deprecated by Work Pulse (POST /auth/login carries a Deprecation header); when
 * the owner switches it off the API answers 403 auth.password_login_disabled,
 * which is said plainly here rather than read as a CSRF refusal.
 */
function PasswordSignIn({ entry = false, alternatives, headingRef, initialEmail, emailOff, reason, onSignedIn, onUseEmailCode, onPhoneCode = null }: PasswordSignInProps) {
  const t = useT();
  const describe = useDescribeError();
  const describeOtp = useDescribeAuthError();
  const [sendingCode, setSendingCode] = useState(false);
  const [codeFailure, setCodeFailure] = useState<{ message: string; requestId: string | null } | null>(null);
  // Set on every mount (StrictMode mounts twice in development), cleared on unmount.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const [step, setStep] = useState<PasswordStep>("identify");
  const [mode, setMode] = useState<"phone" | "email">(!entry && (initialEmail || emailOff) ? "email" : "phone");
  const [region, setRegion] = useState<string>(DEFAULT_DIAL_REGION);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(initialEmail);
  // The screen focuses this heading when the fallback opens; within it, each step change does too.
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step, headingRef]);

  const login = mode === "phone" ? composePhoneLogin(region, phone) : email.trim();

  const mutation = useMutation({
    mutationFn: signIn,
    onSuccess: onSignedIn,
  });

  /**
   * The mobile number → a one-time code. The answer is the same whatever number was
   * typed; only "offered nowhere" (404) differs, and it is the same for every number.
   */
  const sendPhoneCode = async (phone: string, callbacks: NonNullable<typeof onPhoneCode>) => {
    if (sendingCode) return; // one request at a time: each one may send a message
    setSendingCode(true);
    setCodeFailure(null);
    try {
      const challenge = await startPhoneSignIn(phone);
      if (live.current) callbacks.sent(phone, challenge);
    } catch (error) {
      if (!live.current) return;
      if (isApiError(error) && error.code === "not_found") {
        callbacks.off();
        setStep("password");
      } else if (otpReason(error) === "otp.channel_unavailable") {
        setCodeFailure({ message: t("phoneCode.channelUnavailable"), requestId: isApiError(error) ? error.requestId : null });
      } else if (isApiError(error) && error.code === "forbidden") {
        // The start uses no Rails session or CSRF token, so its 403 is never "the session changed": Work Pulse
        // refused the request itself (an Origin it does not trust, or Fetch Metadata). The body gives no reason
        // (CG-013), so the words stay neutral and the reference goes to support.
        setCodeFailure({ message: t("phoneCode.unavailableHere"), requestId: error.requestId });
      } else {
        const described = describeOtp(error);
        setCodeFailure({ message: described.message, requestId: described.requestId });
      }
    } finally {
      if (live.current) setSendingCode(false);
    }
  };

  const identify = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!login) return;
    if (entry && mode === "phone" && onPhoneCode) return void sendPhoneCode(login, onPhoneCode);
    // No request here: the next step is the same whatever was typed.
    setStep("password");
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || !login) return; // one sign-in at a time; a write is never sent twice
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    mutation.mutate({ login, password });
  };

  const change = () => {
    mutation.reset();
    setStep("identify");
  };

  function signInFailure(error: unknown): { message: string; requestId: string | null } {
    if (isApiError(error)) {
      if (error.code === "unauthenticated") return { message: t("signIn.failed"), requestId: null };
      if (error.code === "forbidden" && error.details.some((detail) => detail.code === "auth.password_login_disabled")) {
        return { message: t("signIn.passwordDisabled"), requestId: error.requestId };
      }
      // Otherwise, on login, 403 is the CSRF refusal (stale token from another tab).
      if (error.code === "forbidden") return { message: t("signIn.sessionChanged"), requestId: error.requestId };
      if (error.code === "rate_limited" && error.retryAfterSeconds) {
        return { message: t("signIn.rateLimited", { seconds: error.retryAfterSeconds }), requestId: error.requestId };
      }
    }
    const described = describe(error);
    return { message: described.message, requestId: described.requestId };
  }
  const failure = mutation.isError ? signInFailure(mutation.error) : null;

  const backToEmail = onUseEmailCode ? (
    <div className={styles.fallback}>
      <TextButton onPress={onUseEmailCode}>{t("signIn.backToEmail")}</TextButton>
    </div>
  ) : null;

  return (
    <>
      {entry && step === "identify" ? (
        <p className={styles.eyebrow}>
          <Icon name="report" size="sm" />
          {t("auth.platformLabel")}
        </p>
      ) : null}
      <h1 ref={headingRef} tabIndex={-1}>
        {step === "forgot" ? t("signIn.forgotTitle") : t("signIn.heading")}
      </h1>

      {step === "identify" ? (
        <Fragment key="identify">
          <p className={styles.muted}>
            {entry ? t("signIn.introEntry") : mode === "phone" ? t("signIn.introPhone") : t("signIn.introEmail")}
          </p>
          {emailOff ? <Notice tone="info">{t("signIn.emailOff")}</Notice> : null}
          {reason ? <Notice tone="info">{t(REASON_MESSAGE[reason])}</Notice> : null}
          {codeFailure ? (
            <Notice tone="error">
              <p>{codeFailure.message}</p>
              <ErrorReference requestId={codeFailure.requestId} />
            </Notice>
          ) : null}

          <Form className={styles.form} onSubmit={identify} aria-label={t("signIn.title")}>
            {mode === "phone" ? (
              <PhoneField region={region} onRegionChange={setRegion} value={phone} onChange={setPhone} />
            ) : (
              <EmailField value={email} onChange={setEmail} />
            )}
            {/* Not isDisabled while sending: sendPhoneCode() ignores presses until the answer, and the label says why. */}
            <Button type="submit" block data-busy={sendingCode || undefined}>
              {sendingCode ? t("signIn.sendingCode") : t("signIn.continue")}
              {sendingCode ? null : (
                <span className={styles.buttonEnd}>
                  <Icon name="arrowNext" size="sm" />
                </span>
              )}
            </Button>
            <p role="status" className="visually-hidden">
              {sendingCode ? t("signIn.sendingCode") : ""}
            </p>
          </Form>

          {entry ? (
            <>
              {alternatives}
            </>
          ) : (
            <>
              <p className={styles.or}>{t("auth.or")}</p>
              <Button variant="quiet" block onPress={() => setMode(mode === "phone" ? "email" : "phone")}>
                <Icon name={mode === "phone" ? "mail" : "phone"} size="sm" />
                {mode === "phone" ? t("signIn.useEmail") : t("signIn.usePhone")}
              </Button>
              {backToEmail}
            </>
          )}
        </Fragment>
      ) : step === "forgot" ? (
        <Fragment key="forgot">
          <span className={styles.badge}>{t("auth.notAvailableYet")}</span>
          <p className={styles.muted}>{t("signIn.forgotLead")}</p>
          <Notice tone="info">{t("signIn.forgotHelp")}</Notice>
          <Button
            block
            onPress={() => {
              mutation.reset();
              setStep("password");
            }}
          >
            {t("signIn.backToPassword")}
          </Button>
        </Fragment>
      ) : (
        <Fragment key="password">
          <p className={styles.muted}>{t("signIn.passwordIntro")}</p>
          {emailOff || entry ? null : <Notice tone="info">{t("signIn.passwordDeprecated")}</Notice>}

          <div className={styles.identity}>
            <p className={styles.identityText}>
              <span className={`${styles.muted} ${styles.small}`}>{t("signIn.signingInAs")}</span>
              <span className={`${styles.identityValue} figures`} dir="ltr">
                {login}
              </span>
            </p>
            <TextButton onPress={change} aria-label={t("signIn.changeLabel", { login: login ?? "" })}>
              {t("signIn.change")}
            </TextButton>
          </div>

          {failure ? (
            <Notice tone="error">
              <p>{failure.message}</p>
              <ErrorReference requestId={failure.requestId} />
            </Notice>
          ) : null}

          <Form className={styles.form} onSubmit={submit} aria-label={t("signIn.title")}>
            {/* Password managers pair the saved password with this username. */}
            <input type="text" name="username" autoComplete="username" value={login ?? ""} readOnly hidden />
            <PasswordField
              name="password"
              label={t("signIn.password")}
              autoComplete="current-password"
              isRequired
              labelAction={<TextButton onPress={() => setStep("forgot")}>{t("signIn.forgot")}</TextButton>}
              errorMessage={t("signIn.passwordRequired")}
              isDisabled={mutation.isPending}
            />
            {/* The label changes while signing in, and a polite status announces it. React Aria's
                isPending is not used: its announcer leaves an unlabelled element behind when the
                button unmounts on navigation (axe role-img-alt). */}
            <Button type="submit" block>
              {mutation.isPending ? t("signIn.submitting") : t("signIn.submit")}
            </Button>
            <p role="status" className="visually-hidden">
              {mutation.isPending ? t("signIn.submitting") : ""}
            </p>
          </Form>
        </Fragment>
      )}
    </>
  );
}
