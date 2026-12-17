# Iconography: draft v0.1

| Rule | Value |
|---|---|
| Grid | 24 × 24, with a 2 px live-area margin. Also drawn at 16 and 20 for dense UI (scale the 24 master and check pixel snapping). |
| Stroke | 2 px, `currentColor`, round caps and round joins. This is the logo's construction at icon scale. |
| Corners | 2.5–3 px radius on rectangles. Curves are circle arcs wherever possible. |
| Style | Outline by default. **The only filled-state icon is the seal ("approved")**, so "done" is always recognisable. |
| Colour | Icons inherit the text colour. Status icons take their status colour *and* sit next to a word (see `../colors.md`, colour blindness). |
| Direction | Icons with direction (handover, arrows, "next") are **mirrored in RTL**. Clocks, checkmarks and the seal are not mirrored, except the seal glyph itself, which follows the logo rule (3 in LTR, ع in RTL). |
| Accessibility | Decorative icons get `aria-hidden="true"`. Icon-only buttons need an accessible label in both languages. |
| Source | Custom starter set below. To fill gaps, use **Lucide** (ISC licence; also 24 grid, 2 px stroke, round caps, so it matches). Restyle anything taken from it to these rules. |

## Starter set (10)

| File | Meaning |
|---|---|
| `icon-punch-in.svg` | Attendance and punch |
| `icon-shift.svg` | Shift or schedule |
| `icon-handover.svg` | Handover (mirrors in RTL) |
| `icon-approved.svg` | Approved, accepted (the seal) |
| `icon-attention.svg` | Needs attention, shortage |
| `icon-branch.svg` | Branch |
| `icon-stock.svg` | Stock or inventory |
| `icon-drawer.svg` | Cash drawer, till |
| `icon-request.svg` | Employee request |
| `icon-people.svg` | Team or employees |

New icons follow the naming pattern `icon-<noun>[-<modifier>].svg` and are reviewed against this sheet before they are added.
