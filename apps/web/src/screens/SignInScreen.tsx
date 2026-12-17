import { composePhoneLogin, DEFAULT_DIAL_REGION, isApiError } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Fragment, useState, type FormEvent } from "react";
import { Form } from "react-aria-components";
import { signIn } from "../api/session";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { EmailField } from "../auth/EmailField";
import { PasswordField } from "../auth/PasswordField";
import { PhoneField } from "../auth/PhoneField";
import { TextButton } from "../auth/TextButton";
import { useStepFocus } from "../auth/useStepFocus";
import { Button } from "../components/Button";
import { ErrorReference, Notice, useDescribeError } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { useSessionLifecycle } from "../session/lifecycle";
import type { SignInReason } from "../session/redirect";

const route = getRouteApi("/sign-in");

const REASON_MESSAGE = {
  expired: "signIn.sessionEnded",
  "signed-out": "signIn.signedOut",
  "signed-out-elsewhere": "signIn.sessionEnded",
} as const satisfies Record<SignInReason, string>;

type Step = "identify" | "password" | "forgot";

/**
 * Sign-in in two steps: who (mobile number, or email), then the password.
 *
 * Enumeration-safe by construction. "Continue" sends nothing: the API has no
 * call that says whether a number has an account, and the screen never asks.
 * Everyone gets the password step, and a failed sign-in reads the same for a
 * wrong password, an unknown number and an inactive account, as the API's
 * single 401 does. "New to 3asb?" is offered to everyone, never because of the
 * number typed.
 *
 * "Forgot password?" opens its own step, which says plainly that resetting by
 * code is not available yet and whom to ask. Work Pulse has the recovery flow
 * designed but not in the API (CG-011), so nothing here pretends to send a code.
 */
export function SignInScreen() {
  const t = useT();
  const describe = useDescribeError();
  const lifecycle = useSessionLifecycle();
  const search = route.useSearch();
  useDocumentTitle(t("signIn.title"));

  const [step, setStep] = useState<Step>("identify");
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [region, setRegion] = useState<string>(DEFAULT_DIAL_REGION);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const heading = useStepFocus(step);

  const login = mode === "phone" ? composePhoneLogin(region, phone) : email.trim();

  const mutation = useMutation({
    mutationFn: signIn,
    onSuccess: (me) => lifecycle.signedIn(me, search.redirect),
  });

  const identify = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // No request here: the next step is the same whatever was typed.
    if (login) setStep("password");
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
      // On login, the contract documents 403 only as a CSRF refusal (stale token from another tab).
      if (error.code === "forbidden") return { message: t("signIn.sessionChanged"), requestId: error.requestId };
      if (error.code === "rate_limited" && error.retryAfterSeconds) {
        return { message: t("signIn.rateLimited", { seconds: error.retryAfterSeconds }), requestId: error.requestId };
      }
    }
    const described = describe(error);
    return { message: described.message, requestId: described.requestId };
  }
  const failure = mutation.isError ? signInFailure(mutation.error) : null;

  return (
    <AuthLayout>
      <h1 ref={heading} tabIndex={-1}>
        {step === "forgot" ? t("signIn.forgotTitle") : t("signIn.title")}
      </h1>

      {step === "identify" ? (
        <Fragment key="identify">
          <p className={styles.muted}>{mode === "phone" ? t("signIn.introPhone") : t("signIn.introEmail")}</p>
          {search.reason ? <Notice tone="info">{t(REASON_MESSAGE[search.reason])}</Notice> : null}

          <Form className={styles.form} onSubmit={identify} aria-label={t("signIn.title")}>
            {mode === "phone" ? (
              <PhoneField region={region} onRegionChange={setRegion} value={phone} onChange={setPhone} />
            ) : (
              <EmailField value={email} onChange={setEmail} />
            )}
            <Button type="submit" block>
              {t("signIn.continue")}
            </Button>
          </Form>

          <div className={styles.links}>
            <TextButton onPress={() => setMode(mode === "phone" ? "email" : "phone")}>
              {mode === "phone" ? t("signIn.useEmail") : t("signIn.usePhone")}
            </TextButton>
          </div>

          <hr className={styles.divider} />
          <p>
            {t("signIn.newHere")}{" "}
            <Link to="/welcome" className={styles.textLink}>
              {t("signIn.getStarted")}
            </Link>
          </p>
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
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={login ?? ""}
              readOnly
              hidden
            />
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
    </AuthLayout>
  );
}
