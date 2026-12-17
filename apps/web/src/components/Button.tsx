import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import styles from "./Button.module.css";

export interface ButtonProps extends Omit<AriaButtonProps, "className"> {
  variant?: "primary" | "quiet";
  /** Stretch to the container's inline size. */
  block?: boolean;
}

export function Button({ variant = "primary", block = false, ...props }: ButtonProps) {
  return <AriaButton {...props} className={styles.button} data-variant={variant} data-block={block || undefined} />;
}
