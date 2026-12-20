import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import type { Ref } from "react";
import styles from "./Button.module.css";

export interface ButtonProps extends Omit<AriaButtonProps, "className"> {
  variant?: "primary" | "quiet";
  /** Stretch to the container's inline size. */
  block?: boolean;
  /** React 19 passes ref as a prop; used to return focus to the button. */
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ variant = "primary", block = false, ...props }: ButtonProps) {
  return <AriaButton {...props} className={styles.button} data-variant={variant} data-block={block || undefined} />;
}
