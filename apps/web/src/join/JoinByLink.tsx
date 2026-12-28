import { composePhoneLogin, DEFAULT_DIAL_REGION, isApiError } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { FieldError, Form, Input, Label, TextField } from "react-aria-components";
import {
  createRegistrationRequest,
  getRegistrationStatus,
  resendRegistrationCode,
  resolveRegistrationLink,
  verifyRegistrationRequest,
  type OtpChallenge,
  type OtpChannel,
} from "../api/onboarding";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { useDescribeAuthError } from "../auth/authErrors";
import { ChannelChoice, channelsFor } from "../auth/ChannelChoice";
import { CodeStep } from "../auth/CodeStep";
import { EmailField } from "../auth/EmailField";
import { readInviteToken } from "../auth/inviteToken";
import { PhoneField } from "../auth/PhoneField";
import { TextButton } from "../auth/TextButton";
import { useStepFocus } from "../auth/useStepFocus";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";

const route = getRouteApi("/join");

type Step =
  | { name: "link" }
  | { name: "details"; token: string }
  | { name: "code"; challenge: OtpChallenge }
  | { name: "submitted" };

/**
 * Asking to join a business through its invite link: link → details → code →
 * submitted. The business comes only from the link (contract). Whether the
 * request is approved is the business's decision, so the last step says only
 * that it was sent. Reached from an invite link itself, or from "I have an
 * invite link" on the business search (onSearchInstead goes back there).
 */
export function JoinByLink({ onSearchInstead }: { onSearchInstead: () => void }) {
  const t = useT();
  const describe = useDescribeAuthError();
  const navigate = useNavigate();
  const search = route.useSearch();
  useDocumentTitle(t("join.title"));

  const [step, setStep] = useState<Step>({ name: "link" });
  const [pasted, setPasted] = useState(search.registration_token ?? "");
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [region, setRegion] = useState<string>(DEFAULT_DIAL_REGION);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<OtpChannel>("sms");
  const heading = useStepFocus(step.name);

  const resolving = useMutation({
    mutationFn: async (token: string) => {
      await resolveRegistrationLink(token);
      return token;
    },
    onSuccess: (token) => setStep({ name: "details", token }),
  });
  const requesting = useMutation({
    mutationFn: createRegistrationRequest,
    onSuccess: (challenge) => setStep({ name: "code", challenge }),
  });

  // A link opened from a message: check it once, then drop the token from the address bar
  // so it does not stay in history or leak through a referrer.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const token = search.registration_token ? readInviteToken(search.registration_token) : null;
    if (!token) return;
    void navigate({ to: "/join", search: {}, replace: true });
    resolving.mutate(token);
  }, [search.registration_token, navigate, resolving]);

  const restart = () => {
    resolving.reset();
    requesting.reset();
    setStep({ name: "link" });
  };

  const checkLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = readInviteToken(pasted);
    if (resolving.isPending || !token) return;
    resolving.mutate(token);
  };

  const contact = mode === "phone" ? composePhoneLogin(region, phone) : email.trim();
  const sendDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requesting.isPending || step.name !== "details" || !contact) return;
    const data = new FormData(event.currentTarget);
    requesting.mutate({
      registrationToken: step.token,
      firstName: String(data.get("firstName") ?? "").trim(),
      lastName: String(data.get("lastName") ?? "").trim(),
      contact: mode === "phone" ? { kind: "phone", value: contact } : { kind: "email", value: contact },
      channel,
    });
  };
  const switchMode = () => {
    const next = mode === "phone" ? "email" : "phone";
    setMode(next);
    setChannel(channelsFor(next)[0] ?? "sms");
    requesting.reset();
  };

  const linkInvalid = resolving.isError && isApiError(resolving.error) && resolving.error.code === "not_found";
  const resolveFailure = resolving.isError && !linkInvalid ? describe(resolving.error) : null;
  const requestInvalidLink = requesting.isError && isApiError(requesting.error) && requesting.error.code === "not_found";
  const requestFailure = requesting.isError && !requestInvalidLink ? describe(requesting.error) : null;

  return (
    <AuthLayout>
      {step.name === "link" ? (
        <Fragment key="link">
          <h1 ref={heading} tabIndex={-1}>
            {t("join.title")}
          </h1>
          <p className={styles.muted}>{t("join.intro")}</p>
          {resolveFailure ? (
            <Notice tone="error">
              <p>{resolveFailure.message}</p>
              <ErrorReference requestId={resolveFailure.requestId} />
            </Notice>
          ) : null}
          <Form
            className={styles.form}
            onSubmit={checkLink}
            aria-label={t("join.title")}
            validationErrors={linkInvalid ? { invite: t("join.linkInvalid") } : {}}
          >
            <TextField
              name="invite"
              value={pasted}
              onChange={(value) => {
                setPasted(value);
                resolving.reset();
              }}
              isRequired
              isDisabled={resolving.isPending}
              validate={(value) => (readInviteToken(value) ? null : t("join.linkRequired"))}
              className={styles.field}
            >
              <Label className={styles.label}>{t("join.link")}</Label>
              <Input className={styles.input} dir="ltr" spellCheck={false} autoComplete="off" />
              <FieldError className={styles.error} />
            </TextField>
            <Button type="submit" block>
              {resolving.isPending ? t("auth.verifying") : t("signIn.continue")}
            </Button>
            <p role="status" className="visually-hidden">
              {resolving.isPending ? t("auth.verifying") : ""}
            </p>
          </Form>
          <div className={styles.links}>
            <TextButton onPress={onSearchInstead}>{t("joinRequest.searchTitle")}</TextButton>
            <Link to="/welcome" className={styles.textLink}>
              {t("welcome.title")}
            </Link>
            <Link to="/sign-in" className={styles.textLink}>
              {t("auth.backToSignIn")}
            </Link>
          </div>
        </Fragment>
      ) : step.name === "details" ? (
        <Fragment key="details">
          <h1 ref={heading} tabIndex={-1}>
            {t("join.detailsTitle")}
          </h1>
          <p className={styles.muted}>{t("join.detailsIntro")}</p>
          {requestInvalidLink ? (
            <Notice tone="error">
              <p>{t("join.linkInvalid")}</p>
              <TextButton onPress={restart}>{t("auth.startOver")}</TextButton>
            </Notice>
          ) : requestFailure ? (
            <Notice tone="error">
              <p>{requestFailure.message}</p>
              <ErrorReference requestId={requestFailure.requestId} />
            </Notice>
          ) : null}
          <Form className={styles.form} onSubmit={sendDetails} aria-label={t("join.detailsTitle")}>
            <TextField name="firstName" isRequired isDisabled={requesting.isPending} className={styles.field}>
              <Label className={styles.label}>{t("join.firstName")}</Label>
              <Input className={styles.input} autoComplete="given-name" />
              <FieldError className={styles.error}>{t("join.nameRequired")}</FieldError>
            </TextField>
            <TextField name="lastName" isRequired isDisabled={requesting.isPending} className={styles.field}>
              <Label className={styles.label}>{t("join.lastName")}</Label>
              <Input className={styles.input} autoComplete="family-name" />
              <FieldError className={styles.error}>{t("join.nameRequired")}</FieldError>
            </TextField>
            {mode === "phone" ? (
              <PhoneField region={region} onRegionChange={setRegion} value={phone} onChange={setPhone} isDisabled={requesting.isPending} />
            ) : (
              <EmailField value={email} onChange={setEmail} autoComplete="email" isDisabled={requesting.isPending} />
            )}
            <ChannelChoice options={channelsFor(mode)} value={channel} onChange={setChannel} isDisabled={requesting.isPending} />
            <Button type="submit" block>
              {requesting.isPending ? t("auth.sending") : t("auth.sendCode")}
            </Button>
            <p role="status" className="visually-hidden">
              {requesting.isPending ? t("auth.sending") : ""}
            </p>
          </Form>
          <div className={styles.links}>
            <TextButton onPress={switchMode}>{mode === "phone" ? t("signIn.useEmail") : t("signIn.usePhone")}</TextButton>
          </div>
        </Fragment>
      ) : step.name === "code" ? (
        <CodeStep
          title={t("join.codeTitle")}
          intro={t("join.codeIntro")}
          headingRef={heading}
          challenge={step.challenge}
          verify={verifyRegistrationRequest}
          resend={resendRegistrationCode}
          // Polls while the code is on its way: progress, a WhatsApp → SMS fallback and the current expiry.
          fetchStatus={getRegistrationStatus}
          onVerified={() => setStep({ name: "submitted" })}
          onRestart={restart}
        />
      ) : (
        <Fragment key="submitted">
          <h1 ref={heading} tabIndex={-1}>
            {t("join.submittedTitle")}
          </h1>
          <p>{t("join.submittedBody")}</p>
          <div className={styles.links}>
            <Link to="/sign-in" className={styles.textLink}>
              {t("auth.backToSignIn")}
            </Link>
          </div>
        </Fragment>
      )}
    </AuthLayout>
  );
}
