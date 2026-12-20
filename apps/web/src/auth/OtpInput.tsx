import { toAsciiDigits } from "@3asb/core";
import { useState, type CSSProperties, type Ref } from "react";
import { FieldError, Input, Label, TextField } from "react-aria-components";
import styles from "./Auth.module.css";

export interface OtpInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  length?: number;
  isInvalid?: boolean;
  isDisabled?: boolean;
  errorMessage?: string;
  /** The native input, for moving focus back to it after a wrong code. */
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * A one-time code shown as boxes. One native input does the work: typing,
 * paste, SMS autofill (autocomplete="one-time-code"), Backspace, selection and
 * screen readers all behave as for any text field. The boxes are its visual
 * layer only (aria-hidden). Arabic-Indic digits are converted. Always left to
 * right: a code reads the same in both languages.
 */
export function OtpInput({ label, value, onChange, length = 6, isInvalid, isDisabled, errorMessage, inputRef }: OtpInputProps) {
  const [focused, setFocused] = useState(false);
  const digits = value.split("");
  return (
    <TextField
      value={value}
      onChange={(typed) => onChange(toAsciiDigits(typed).replace(/\D/g, "").slice(0, length))}
      isInvalid={isInvalid}
      isDisabled={isDisabled}
      className={styles.field}
    >
      <Label className={styles.label}>{label}</Label>
      <div className={styles.otp} dir="ltr" data-invalid={isInvalid || undefined} style={{ "--otp-length": length } as CSSProperties}>
        <Input
          ref={inputRef}
          className={styles.otpNative}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          spellCheck={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {Array.from({ length }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={`${styles.otpBox} figures`}
            data-filled={digits[index] ? true : undefined}
            data-active={focused && index === Math.min(digits.length, length - 1) ? true : undefined}
          >
            {digits[index] ?? ""}
          </span>
        ))}
      </div>
      <FieldError className={styles.error}>{errorMessage}</FieldError>
    </TextField>
  );
}
