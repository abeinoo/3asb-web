import approved from "../../../../docs/brand/identity/iconography/icon-approved.svg?raw";
import attention from "../../../../docs/brand/identity/iconography/icon-attention.svg?raw";
import shift from "../../../../docs/brand/identity/iconography/icon-shift.svg?raw";
import stock from "../../../../docs/brand/identity/iconography/icon-stock.svg?raw";
import arrowNext from "./icons/icon-arrow-next.svg?raw";
import globe from "./icons/icon-globe.svg?raw";
import info from "./icons/icon-info.svg?raw";
import mail from "./icons/icon-mail.svg?raw";
import phone from "./icons/icon-phone.svg?raw";
import report from "./icons/icon-report.svg?raw";
import styles from "./Icon.module.css";

/**
 * Icons inlined so they inherit `currentColor`. The markup is the repository's
 * own SVG files, read at build time:
 * - brand starter icons (iconography/icons.md);
 * - app icons in ./icons, drawn to the same rules but NOT yet reviewed against
 *   the icon sheet (see ./icons/README.md).
 * Always decorative here: the word next to the icon carries the meaning.
 */
const ICONS = { approved, attention, shift, stock, arrowNext, globe, info, mail, phone, report } as const;

/** Icons with a direction, mirrored in RTL (icons.md, "Direction"). */
const MIRRORED: ReadonlySet<IconName> = new Set(["arrowNext"]);

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = "md" }: { name: IconName; size?: "sm" | "md" }) {
  return (
    <span
      className={styles.icon}
      data-size={size}
      data-mirror={MIRRORED.has(name) || undefined}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name].trim() }}
    />
  );
}
