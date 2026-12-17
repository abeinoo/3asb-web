import { Button, type ButtonProps } from "react-aria-components";
import styles from "./Auth.module.css";

/** A button that reads as a text link: for switching mode or revealing help, never for submitting. */
export function TextButton(props: Omit<ButtonProps, "className">) {
  return <Button {...props} className={styles.textButton} />;
}
