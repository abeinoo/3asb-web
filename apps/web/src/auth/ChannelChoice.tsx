import { Label, Radio, RadioGroup } from "react-aria-components";
import type { OtpChannel } from "../api/onboarding";
import { useT } from "../i18n/useT";
import styles from "./Auth.module.css";

const LABELS = { sms: "auth.channelSms", whatsapp: "auth.channelWhatsapp", email: "auth.channelEmail" } as const;

/**
 * How the code is sent: SMS or WhatsApp for a number, email for an email
 * (the contract's channel enum). Work Pulse says which are live; a channel
 * that is off comes back as otp.channel_unavailable.
 */
export function ChannelChoice({
  options,
  value,
  onChange,
  isDisabled,
}: {
  options: readonly OtpChannel[];
  value: OtpChannel;
  onChange: (channel: OtpChannel) => void;
  isDisabled?: boolean;
}) {
  const t = useT();
  if (options.length < 2) return null;
  return (
    <RadioGroup
      className={styles.choice}
      value={value}
      onChange={(next) => onChange(next as OtpChannel)}
      isDisabled={isDisabled}
      orientation="horizontal"
    >
      <Label className={styles.label}>{t("auth.channel")}</Label>
      <div className={styles.choiceRow}>
        {options.map((channel) => (
          <Radio key={channel} value={channel} className={styles.radio}>
            <span aria-hidden="true" className={styles.radioMark} />
            {t(LABELS[channel])}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}

export function channelsFor(kind: "phone" | "email"): readonly OtpChannel[] {
  return kind === "phone" ? ["sms", "whatsapp"] : ["email"];
}
