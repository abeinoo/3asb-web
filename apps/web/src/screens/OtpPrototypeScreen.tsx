import { Link } from "@tanstack/react-router";
import { Fragment, useState, type FormEvent } from "react";
import { Form, Label, Radio, RadioGroup } from "react-aria-components";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { OtpInput } from "../auth/OtpInput";
import { TextButton } from "../auth/TextButton";
import { Button } from "../components/Button";
import { Notice } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";

/** The states a reviewer can look at. None of them comes from a server. */
const STATES = ["default", "sending", "invalid", "expired", "limited", "resend"] as const;
type PreviewState = (typeof STATES)[number];

const STATE_LABELS = {
  default: "proto.stateDefault",
  sending: "proto.stateSending",
  invalid: "proto.stateInvalid",
  expired: "proto.stateExpired",
  limited: "proto.stateLimited",
  resend: "proto.stateResend",
} as const satisfies Record<PreviewState, string>;

/** A made-up masked number, shown with the word "example". Never a real destination. */
// No-break spaces (U+00A0): a number never wraps in the middle.
const EXAMPLE_DESTINATION = "+20\u00a010•\u00a0•••\u00a0••34";

/** The policy values from Work Pulse's OTP design (D17), for the preview text only. */
const EXAMPLE_RESEND_SECONDS = 60;
const EXAMPLE_LOCK_SECONDS = 300;

/**
 * UI PROTOTYPE of the phone-code step for the sign-in flow the owner asked for
 * (CG-011). Development builds only: the route is not registered in production.
 *
 * It is deliberately not connected. Nothing is sent, nothing is checked, nothing
 * is stored, and no outcome says a phone is verified: "Verify" and the channel
 * buttons only say so. The state switcher shows how errors would look, using
 * the messages already written for Work Pulse's otp.<reason> answers.
 */
export function OtpPrototypeScreen() {
  const t = useT();
  useDocumentTitle(t("proto.title"));
  const [state, setState] = useState<PreviewState>("default");
  const [code, setCode] = useState("");
  const [pressed, setPressed] = useState(false);

  const disabled = state === "sending" || state === "limited";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPressed(true); // the only effect: say that nothing happened
  };

  const choose = (next: PreviewState) => {
    setState(next);
    setPressed(false);
  };

  return (
    <AuthLayout>
      <p className={styles.prototypeBanner} data-testid="prototype-banner">
        <strong>{t("proto.banner")}</strong>
      </p>

      <h1>{t("proto.title")}</h1>
      <p className={styles.muted}>
        {t("proto.intro", { destination: "⁦" + EXAMPLE_DESTINATION + "⁩" })}{" "}
        <span className={styles.badge}>{t("proto.example")}</span>
      </p>

      <RadioGroup className={styles.choice} value={state} onChange={(next) => choose(next as PreviewState)} orientation="horizontal">
        <Label className={styles.label}>{t("proto.statePreview")}</Label>
        <div className={styles.stateRow}>
          {STATES.map((option) => (
            <Radio key={option} value={option} className={styles.radio}>
              <span aria-hidden="true" className={styles.radioMark} />
              {t(STATE_LABELS[option])}
            </Radio>
          ))}
        </div>
      </RadioGroup>

      <hr className={styles.divider} />

      {/* Keyed by state, so each preview starts clean. */}
      <Fragment key={state}>
        {state === "expired" ? <Notice tone="error">{t("auth.otp.expired")}</Notice> : null}
        {state === "limited" ? (
          <Notice tone="error">{t("auth.tooMany", { seconds: EXAMPLE_LOCK_SECONDS })}</Notice>
        ) : null}
        {pressed ? <Notice tone="info">{t("proto.notConnected")}</Notice> : null}

        <Form className={styles.form} onSubmit={submit} aria-label={t("proto.title")}>
          <OtpInput
            label={t("auth.code")}
            value={code}
            onChange={setCode}
            isDisabled={disabled}
            isInvalid={state === "invalid"}
            errorMessage={t("auth.otp.invalid")}
          />
          <Button type="submit" block isDisabled={disabled}>
            {state === "sending" ? t("auth.sending") : t("auth.verify")}
          </Button>
        </Form>

        <div className={styles.links}>
          {state === "resend" || state === "expired" ? (
            <TextButton onPress={() => setPressed(true)}>{t("auth.resend")}</TextButton>
          ) : (
            <p className={`${styles.muted} ${styles.small}`}>{t("auth.resendIn", { seconds: EXAMPLE_RESEND_SECONDS })}</p>
          )}
        </div>
        <div className={styles.links}>
          <TextButton isDisabled={disabled} onPress={() => setPressed(true)}>
            {t("proto.sendWhatsapp")}
          </TextButton>
          <TextButton isDisabled={disabled} onPress={() => setPressed(true)}>
            {t("proto.sendSms")}
          </TextButton>
        </div>
      </Fragment>

      <hr className={styles.divider} />
      <div className={styles.links}>
        <Link to="/sign-in" className={styles.textLink}>
          {t("proto.changeNumber")}
        </Link>
      </div>
    </AuthLayout>
  );
}
