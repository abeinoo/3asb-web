import { useState, type ReactNode } from "react";
import { Button, FieldError, Group, Input, Label, TextField, type TextFieldProps } from "react-aria-components";
import { useT } from "../i18n/useT";
import styles from "./Auth.module.css";

export interface PasswordFieldProps extends Omit<TextFieldProps, "className" | "children" | "type"> {
  label: string;
  autoComplete: "current-password" | "new-password";
  errorMessage?: string;
  /** An action shown at the end of the label row, such as "Forgot password?". */
  labelAction?: ReactNode;
}

/** A password input with a show/hide toggle. The toggle never submits and keeps the typed value. */
export function PasswordField({ label, errorMessage, autoComplete, labelAction, ...props }: PasswordFieldProps) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  return (
    <TextField {...props} type={visible ? "text" : "password"} className={styles.field}>
      <div className={styles.labelRow}>
        <Label className={styles.label}>{label}</Label>
        {labelAction}
      </div>
      <Group className={styles.inputGroup}>
        <Input className={styles.groupInput} dir="ltr" autoComplete={autoComplete} spellCheck={false} />
        <Button
          className={styles.reveal}
          // The name contains the visible word (WCAG 2.5.3): "Show" → "Show password".
          aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
          aria-pressed={visible}
          isDisabled={props.isDisabled}
          onPress={() => setVisible((shown) => !shown)}
        >
          {visible ? t("auth.hide") : t("auth.show")}
        </Button>
      </Group>
      <FieldError className={styles.error}>{errorMessage}</FieldError>
    </TextField>
  );
}
