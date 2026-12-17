import approved from "../../../../docs/brand/identity/iconography/icon-approved.svg?raw";
import attention from "../../../../docs/brand/identity/iconography/icon-attention.svg?raw";
import styles from "./Icon.module.css";

/**
 * Brand starter icons (iconography/icons.md), inlined so they inherit
 * `currentColor`. The markup is the repository's own SVG files, read at build
 * time. Always decorative here: the word next to the icon carries the meaning.
 */
const ICONS = { approved, attention } as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return <span className={styles.icon} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}
