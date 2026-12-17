import { looksLikeEmail } from "@3asb/core";
import { FieldError, Input, Label, TextField } from "react-aria-components";
import { useT } from "../i18n/useT";
import styles from "./Auth.module.css";

export interface EmailFieldProps {
  value: string;
  onChange: (value: string) => void;
  isDisabled?: boolean;
  autoComplete?: "username" | "email";
}

/** An email input. The check is shape only; Work Pulse decides whether it is valid. */
export function EmailField({ value, onChange, isDisabled, autoComplete = "username" }: EmailFieldProps) {
  const t = useT();
  return (
    <TextField
      name="email"
      type="email"
      value={value}
      onChange={onChange}
      isRequired
      isDisabled={isDisabled}
      validate={(typed) => {
        if (typed.trim() === "") return t("auth.emailRequired");
        return looksLikeEmail(typed) ? null : t("auth.emailInvalid");
      }}
      className={styles.field}
    >
      <Label className={styles.label}>{t("auth.email")}</Label>
      <Input className={styles.input} dir="ltr" autoComplete={autoComplete} spellCheck={false} />
      <FieldError className={styles.error} />
    </TextField>
  );
}
