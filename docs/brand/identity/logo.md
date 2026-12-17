# Logo system: draft v0.3 (for owner approval)

> **v1.0 release candidate (2026-12-15):** the full logo system (symbol, wordmarks, lockups, icons, PNGs, presentation) is in
> [`logo-v1/`](logo-v1/README.md). It is NOT approved, and the Arabic reading is still unvalidated. Everything in this file and in `logo/` is kept as history.

> **v0.3 (2026-12-15): A · Nodes is the owner-selected primary candidate.** This approves a design direction only, not the identity. **The refined A (v0.3) was approved for blind-reading testing on 2026-12-15.**
> - **Symbol:** one continuous stroke with a round node on each of its three ends (head end, joint, tail end). The LTR form reads **3**; the exact mirror is meant to read **ع**. There is no container.
> - **Refinement from the v0.2 A:**
>   - head narrowed to about 0.55 of the tail's width, and its end tucked in
>   - joint lowered (head ≈38% of the height, tail ≈62%)
>   - tail swings wider than the head and ends well past it
>   - nodes spaced further apart (head-to-joint ≈35 units, previously ≈30)
>   - the ink is auto-fitted to the 120-unit box with a 6-unit margin
> - **Two cuts, one skeleton:**
>   - display (stroke 9.4, node radius 10.4): 48 px and up, app icon
>   - small-size cut (stroke 13, node radius 12.5): 16–32 px, favicons and inside the lockups, so the symbol's stroke sits close to the 12-unit wordmark
> - **Files:**
>   - symbols: `symbol-3*.svg`, `symbol-ain*.svg` (plain, `-saffron`, `-reversed`, and `-small` variants of each)
>   - construction: `symbol-master.svg`
>   - icons: `app-icon-v2*.svg`, `favicon-v2*.svg` (tile and `-bare`)
>   - integrated lockups: `lockup-v2-en*.svg` and `lockup-v2-ar*.svg`. The symbol replaces the wordmark's first letter (clipped out), so nothing is doubled. The ع is set 14 units low so its tail descends below the baseline, as an isolated ع does.
> - **Review sheets:** `symbol-a-review.html` (refined against original, true pixels, real sizes 16–512, lockups, icons, master) and `symbol-comparison.html` (A highlighted; B, C and D kept as alternatives).
> - **Arabic reading: NOT validated.** The blind-test kit is in `testing/` (protocol, cards, results template). Known risk: a node near the head may be read as a dot, giving **غ**.
> - **Rebuild:**
>   ```
>   python3 -I -B source/build_symbol.py a-nodes a-nodes-small
>   python3 -I -B source/build_comparison.py
>   python3 -I -B source/build_review.py
>   python3 -I -B source/build_test_kit.py
>   sh source/export_png.sh
>   ```
> - **Archives:** `_archive/v0.1-seal/` holds the seal system. `_archive/v0.2-candidate-c/` holds the v0.2 state, including C's deliverables.
> - Everything below this note describes the v0.1 seal and will be rewritten once a symbol is approved.

## The idea

**Khatm (ختم), the friendly seal.** A round stamp holds one glyph that reads **3** in Latin contexts and, mirrored,
**ع** in Arabic contexts. Arabizi chose the digit 3 for ع because the shapes mirror each other, so 3asb's name
already contains its bilingual symbol. The seal stands for *checked, accepted, accounted for*. It is the product's
audit-first promise (Discovery §2.6) drawn as a happy, everyday object.

## Components

| Component | File | Use |
|---|---|---|
| Symbol, Latin (seal "3") | `logo/symbol-seal.svg` | Default symbol in English and LTR contexts |
| Symbol, Arabic (seal "ع") | `logo/symbol-seal-rtl.svg` | Default symbol in Arabic and RTL contexts. It is the same seal, mirrored. |
| Symbol, one colour | `logo/symbol-seal-ink.svg` | Fax, embossing, stamps, single-colour print |
| Symbol, reversed | `logo/symbol-seal-reversed.svg` | On Ink, Asphalt or photography with a scrim |
| Wordmark EN | `logo/wordmark-en.svg`, `-reversed` | Tight horizontal spaces, product header |
| Wordmark AR | `logo/wordmark-ar.svg`, `-reversed` | Arabic header, Arabic marketing |
| Horizontal lockup EN | `logo/lockup-horizontal-en.svg` | Primary logo, LTR. Seal on the left (start side) |
| Horizontal lockup AR | `logo/lockup-horizontal-ar.svg` | Primary logo, RTL. Seal on the right (start side) |
| Stacked bilingual | `logo/lockup-stacked-bilingual.svg` | Signage, splash screens, social avatars with room, business cards |
| App icon | `logo/app-icon.svg` (+ PNG exports) | iOS, Android, PWA |
| Favicon | `logo/favicon.svg` (+ PNG exports) | Browser tab, 16–32 px |

**Rule of direction:** the symbol always sits on the *start* side of the reading direction, and it reads in that
script: "3" next to Latin, "ع" next to Arabic. Never place the Latin "3" seal next to عصب.

## Construction

All marks come from one system (units are SVG user units):

| Element | Value |
|---|---|
| Stroke weight (wordmarks) | 12 units, round caps and joins |
| Baseline / x-height / ascender | y = 100 / 44 / 16 (x-height = 56; ascender = 84 above the baseline) |
| Curves | Circle arcs only. Radii are multiples of 2 units. |
| Latin "3" | Two right-facing semicircles on one vertical spine. Upper r = 18, lower r = 24 (the lower bowl is larger, for stability). |
| Latin "a", "b" | Circle bowls r = 28 plus a straight stem. Bowls are identical, so the wordmark has a steady rhythm. |
| Latin "s" | Two r = 14 semicircles with flat terminals |
| Arabic ع (initial) | A "c" open to the right, r = 28, spanning x-height to baseline and sitting on the baseline |
| Arabic ص (medial) | Flat loop r = 16 on the baseline, with one tooth (sinne) |
| Arabic ب (final) | Baseline stroke with a 20-unit upturn. The **dot is a small round seal** (r = 8), echoing the symbol. |
| Seal | Disc r = 54 inside a ring r = 52 with an 8-unit stroke. Glyph stroke 11; glyph bowls r = 13 / 17, plus an 8-unit foot. |
| Shared line | The Latin and Arabic wordmarks share the baseline, x-height and stroke, so they sit side by side without adjustment. |

## Clear space and minimum sizes

- **Clear space:** at least **½ the seal's diameter** on all sides of any lockup. For the wordmark alone, use the height of the "a" bowl.
- **Minimum sizes:**

| Asset | Digital | Print |
|---|---|---|
| Horizontal lockup | 96 px wide | 25 mm wide |
| Wordmark (either script) | 64 px wide | 18 mm wide |
| Seal symbol | 20 px | 6 mm |
| Favicon (simplified seal) | 16 px | — |

The seal at 16 px was tested (see `applications/`). The full seal stays recognisable, but the favicon drawing (heavier ring
and glyph) is the one to use below 24 px.

## Colour treatments

**Allowed:**
- Saffron seal + Ink, on Paper or Receipt
- One-colour Ink
- Reversed Paper on Ink or Asphalt
- Saffron seal on Asphalt (dark mode)

**Forbidden:**
- Saffron glyph on a Paper background without the seal disc (1.9:1 contrast)
- Any blue or navy version, which drifts toward Miro
- A Saffron app-icon tile with a black glyph: this is the Miro-style tile ruled out in ideation. The app icon is an **Ink tile with a Saffron seal**.
- Gradients, shadows, outlines or bevels on the mark

## Findings from the stress test (`applications/`)

| Finding | Rule added |
|---|---|
| On a **Saffron background** the Saffron seal disc disappears and only the ring is left | On Saffron, use the **one-colour Ink** seal and lockups (`symbol-seal-ink.svg`) |
| Arabic pages showed the Latin "3" favicon | **⚑ Decision L1:** serve the ع favicon on Arabic-locale pages (recommended), or keep one favicon. The app icon stays "3" (store icons are not localised per user). |
| The sidebar lockup at 24 px tall puts the seal at about 21 px, right at the 20 px minimum | In product headers under 28 px tall, use the **wordmark alone** or the seal alone |
| The favicon is legible at 16 px; the full seal at 16 px is softer | Confirms the favicon-specific drawing below 24 px |

## Exports

`logo/png/` (transparent PNG, rendered from the SVG masters):
- `app-icon-1024`, `-512`, `-192`, `-180`
- `favicon-16`, `-32`, `-48`
- `symbol-seal-512`, `-128`, and the same sizes for `symbol-seal-rtl`

Regenerate them after any change to the masters.

## Misuse

1. Don't redraw the glyph in another font.
2. Don't use the Latin "3" seal inside Arabic layouts, or the "ع" seal inside Latin layouts.
3. Don't stretch, rotate or tilt the seal. It is a stamp, but it is never applied crooked.
4. Don't add a "distressed rubber-stamp" texture. The seal stays clean and modern.
5. Don't place the mark on busy photography without a solid disc or a scrim.
6. Don't put the wordmarks in a container shape other than the seal.
7. Don't set "3asb" in uppercase ("3ASB").

## Production hand-off (before approval for print or app stores)

- [ ] Optical review by a Latin and Arabic type designer. Join weights, the overshoot of round letters, and the ص loop proportion need tuning. Arabic letterforms need a native-reader review in Egypt and KSA.
- [ ] Outline the strokes into filled paths. Export master SVG, PDF (print) and PNG sets.
- [ ] Trademark search on the seal and both wordmarks in Egypt, KSA and target international classes (Discovery Q3).
- [ ] Final app-icon check against iOS and Android masks (squircle and adaptive icon safe zone).
