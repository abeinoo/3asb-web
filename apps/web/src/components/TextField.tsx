import {
  FieldError,
  Input,
  Label,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components";
import styles from "./TextField.module.css";

export interface TextFieldProps extends Omit<AriaTextFieldProps, "className" | "children"> {
  label: string;
  /** Input direction for values such as phone numbers and emails; defaults to the page direction. */
  inputDir?: "ltr" | "rtl" | "auto";
  /** The message shown when the field fails validation (for example, a required field left empty). */
  errorMessage?: string;
}

/** Label, input and error in one accessible field. Errors are shape checks only; Rails validates (FD-10). */
export function TextField({ label, inputDir, errorMessage, ...props }: TextFieldProps) {
  return (
    <AriaTextField {...props} className={styles.field}>
      <Label className={styles.label}>{label}</Label>
      <Input className={styles.input} dir={inputDir} />
      <FieldError className={styles.error}>{errorMessage}</FieldError>
    </AriaTextField>
  );
}
