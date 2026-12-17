import styles from "./Auth.module.css";

/**
 * A tile composition from the Concept 3 (Nuqta) shape kit in brand-ideation.md and
 * ideation-boards.html: squares, quarter-circles, half-circles, circles and the
 * rhombus nuqta. Decoration only (aria-hidden). It is not a logo and does not
 * replace one. Candidate palette, DRAFT. Rounded corners use logical radii, so
 * the composition mirrors with the page direction.
 */
type Shape = "square" | "quarterSS" | "quarterSE" | "quarterES" | "quarterEE" | "half" | "circle" | "nuqta" | "empty";
type Tone = "marigold" | "teal" | "pomegranate" | "ink" | "mist" | "paper";
type Cell = readonly [Shape, Tone?];

/**
 * 6 × 4. Marigold carries the composition; Date Ink, Mist and Paper give it rest.
 * The accents have one job each: a single Pomegranate nuqta is the focal dot, and
 * three Teal pieces fit together at the foot, leading to the Teal tagline line.
 */
const PANEL: readonly Cell[] = [
  ["quarterEE", "marigold"], ["square", "mist"], ["empty"], ["half", "marigold"], ["quarterES", "ink"], ["empty"],
  ["nuqta", "ink"], ["quarterSS", "marigold"], ["circle", "paper"], ["square", "marigold"], ["nuqta", "pomegranate"], ["quarterSE", "mist"],
  ["half", "mist"], ["empty"], ["quarterEE", "ink"], ["quarterSS", "teal"], ["square", "paper"], ["half", "marigold"],
  ["square", "marigold"], ["quarterES", "paper"], ["half", "teal"], ["square", "teal"], ["empty"], ["nuqta", "marigold"],
];

/**
 * The mobile header's row. The first seven show on the narrowest screens, so the
 * one Pomegranate nuqta and the Teal piece are among them.
 */
const STRIP: readonly Cell[] = [
  ["quarterEE", "marigold"], ["square", "mist"], ["nuqta", "ink"], ["half", "teal"], ["quarterSS", "marigold"],
  ["nuqta", "pomegranate"], ["circle", "paper"], ["square", "marigold"], ["quarterSE", "ink"], ["half", "mist"],
];

export function NuqtaMosaic({ variant }: { variant: "panel" | "strip" }) {
  const cells = variant === "panel" ? PANEL : STRIP;
  return (
    <div className={styles.mosaic} data-variant={variant} aria-hidden="true">
      {cells.map(([shape, tone], index) => (
        <span key={index} className={styles.tile} data-shape={shape} data-tone={tone} />
      ))}
    </div>
  );
}
