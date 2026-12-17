import { composePhoneLogin, DEFAULT_DIAL_REGION, isApiError } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useState, type FormEvent } from "react";
import { Form } from "react-aria-components";
import {
  completeActivation,
  resendActivationCode,
  startActivation,
  verifyActivationCode,
  type OtpChallenge,
  type OtpChannel,
} from "../api/onboarding";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { useDescribeAuthError } from "../auth/authErrors";
import { ChannelChoice, channelsFor } from "../auth/ChannelChoice";
import { CodeStep } from "../auth/CodeStep";
import { EmailField } from "../auth/EmailField";
import { PasswordField } from "../auth/PasswordField";
import { PhoneField } from "../auth/PhoneField";
import { TextButton } from "../auth/TextButton";
import { useStepFocus } from "../auth/useStepFocus";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { useSessionLifecycle } from "../session/lifecycle";

type Step = { name: "identify" } | { name: "code"; challenge: OtpChallenge } | { name: "password"; activationToken: string };

/**
 * First-time activation of an account a business created: identifier → code →
 * password → signed in. startActivation answers the same whether or not an
 * account is waiting, so the code step never says one exists.
 */
export function ActivateScreen() {
  const t = useT();
  const describe = useDescribeAuthError();
  const lifecycle = useSessionLifecycle();
  useDocumentTitle(t("activate.title"));

  const [step, setStep] = useState<Step>({ name: "identify" });
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [region, setRegion] = useState<string>(DEFAULT_DIAL_REGION);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<OtpChannel>("sms");
  const heading = useStepFocus(step.name);

  const identifier = mode === "phone" ? composePhoneLogin(region, phone) : email.trim();
  const switchMode = () => {
    const next = mode === "phone" ? "email" : "phone";
    setMode(next);
    setChannel(channelsFor(next)[0] ?? "sms");
    starting.reset();
  };

  const starting = useMutation({
    mutationFn: () => startActivation(identifier ?? "", channel),
    onSuccess: (challenge) => setStep({ name: "code", challenge }),
  });
  const finishing = useMutation({
    mutationFn: ({ token, password }: { token: string; password: string }) => completeActivation(token, password),
    onSuccess: (me) => lifecycle.signedIn(me, undefined),
  });

  const restart = () => {
    starting.reset();
    finishing.reset();
    setStep({ name: "identify" });
  };

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (starting.isPending || !identifier) return;
    starting.mutate();
  };

  const [mismatch, setMismatch] = useState(false);
  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (finishing.isPending || step.name !== "password") return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    setMismatch(password !== confirmation);
    if (password !== confirmation) return;
    finishing.mutate({ token: step.activationToken, password });
  };

  const startFailure = starting.isError ? describe(starting.error) : null;
  const finishFailure = finishing.isError ? describe(finishing.error) : null;
  // Work Pulse's password rules are not in the contract; its own message is the only description.
  const passwordRule =
    finishing.isError && isApiError(finishing.error) && finishing.error.code === "validation_failed"
      ? (finishing.error.details.find((detail) => detail.field === "password")?.message ?? null)
      : null;

  return (
    <AuthLayout>
      {step.name === "identify" ? (
        <Fragment key="identify">
          <h1 ref={heading} tabIndex={-1}>
            {t("activate.title")}
          </h1>
          <p className={styles.muted}>{t("activate.intro")}</p>
          {startFailure ? (
            <Notice tone="error">
              <p>{startFailure.message}</p>
              <ErrorReference requestId={startFailure.requestId} />
            </Notice>
          ) : null}
          <Form className={styles.form} onSubmit={send} aria-label={t("activate.title")}>
            {mode === "phone" ? (
              <PhoneField region={region} onRegionChange={setRegion} value={phone} onChange={setPhone} isDisabled={starting.isPending} />
            ) : (
              <EmailField value={email} onChange={setEmail} autoComplete="email" isDisabled={starting.isPending} />
            )}
            <ChannelChoice options={channelsFor(mode)} value={channel} onChange={setChannel} isDisabled={starting.isPending} />
            <Button type="submit" block>
              {starting.isPending ? t("auth.sending") : t("auth.sendCode")}
            </Button>
            <p role="status" className="visually-hidden">
              {starting.isPending ? t("auth.sending") : ""}
            </p>
          </Form>
          <div className={styles.links}>
            <TextButton onPress={switchMode}>{mode === "phone" ? t("signIn.useEmail") : t("signIn.usePhone")}</TextButton>
            <Link to="/sign-in" className={styles.textLink}>
              {t("auth.backToSignIn")}
            </Link>
          </div>
        </Fragment>
      ) : step.name === "code" ? (
        <CodeStep
          title={t("activate.codeTitle")}
          intro={t("activate.codeIntro")}
          headingRef={heading}
          challenge={step.challenge}
          // Never "we sent a code to …": the answer is the same whether or not an account is waiting.
          showDestination={false}
          verify={verifyActivationCode}
          resend={resendActivationCode}
          onVerified={(activationToken) => setStep({ name: "password", activationToken })}
          onRestart={restart}
        />
      ) : (
        <Fragment key="password">
          <h1 ref={heading} tabIndex={-1}>
            {t("activate.passwordTitle")}
          </h1>
          <p className={styles.muted}>{t("activate.passwordIntro")}</p>
          {finishFailure && !passwordRule ? (
            <Notice tone="error">
              <p>{finishFailure.message}</p>
              <ErrorReference requestId={finishFailure.requestId} />
              {finishFailure.restart ? <TextButton onPress={restart}>{t("auth.startOver")}</TextButton> : null}
            </Notice>
          ) : null}
          <Form
            className={styles.form}
            onSubmit={finish}
            aria-label={t("activate.passwordTitle")}
            validationErrors={{
              ...(passwordRule ? { password: passwordRule } : {}),
              ...(mismatch ? { confirmation: t("activate.mismatch") } : {}),
            }}
          >
            <input type="text" name="username" autoComplete="username" value={identifier ?? ""} readOnly hidden />
            <PasswordField
              name="password"
              label={t("activate.newPassword")}
              autoComplete="new-password"
              isRequired
             
              errorMessage={passwordRule ?? t("signIn.passwordRequired")}
              isDisabled={finishing.isPending}
            />
            <PasswordField
              name="confirmation"
              label={t("activate.confirmPassword")}
              autoComplete="new-password"
              isRequired
              errorMessage={mismatch ? t("activate.mismatch") : t("signIn.passwordRequired")}
              isDisabled={finishing.isPending}
            />
            <Button type="submit" block>
              {finishing.isPending ? t("activate.finishing") : t("activate.finish")}
            </Button>
            <p role="status" className="visually-hidden">
              {finishing.isPending ? t("activate.finishing") : ""}
            </p>
          </Form>
        </Fragment>
      )}
    </AuthLayout>
  );
}
