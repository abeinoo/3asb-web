# 3asb / عصب logo system v1.0: release candidate (NOT approved)

> **Status 2026-12-15: approved by the owner for blind-reading testing.** This is not final approval. The Arabic reading is still unvalidated.

Built on 2026-12-15 for owner review. Open **[presentation.html](presentation.html)**, or see `previews/presentation-full.png`.
Earlier versions are untouched: `../logo/` (v0.1 seal, v0.2/v0.3 explorations, archives, blind-test kit).

## The logo

- **Symbol: "three branches, one stroke".**
  - One cubic-Bézier stroke with a round node on each end: head end, joint and tail end.
  - LTR it reads **3**. The mirrored form is intended to read **ع**. The mirror is baked into the path coordinates, not applied as a transform.
  - No container.
- **Horizontal lockups.** The symbol *is* the first letter: symbol + `asb`, and symbol (ع) + `صب`. Nothing is repeated. In Arabic, the ع sits slightly low so its tail dips below the baseline, as an isolated ع does.
- **Stacked and bilingual lockups.** The symbol works as an emblem above or beside the full names.
- **Wordmarks.**
  - Drawn geometric monoline, stroke 14, round caps.
  - `3asb` and `عصب` share one baseline, x-height and stroke weight, and are built to sit with Readex Pro.
  - The dot of ب is a small round node that echoes the symbol.
- **Colour.** Ink `#1C1A17` on Saffron `#FFAD14` (primary, 9.3:1), ink on white or warm white `#FAF8F4`, and reversed on ink.
- **App icon.** Ink tile with a saffron symbol. A saffron tile was avoided because it sits too close to Miro's icon.
- **No ® or ™.** The name is not registered.

### What changed from refined A (v0.3), and why

| Change | Why |
|---|---|
| Weight raised: stroke 9 → 15, nodes r 10 → 12.5 | The brief asks for a bold, memorable mark that matches a bold wordmark |
| Head opened: end T (76,18) → (80,20), bowl leftmost x 40 → 37, joint (64,51) → (66,53) | At the bold weight the v0.3 head counter closed up and the head node crowded the curl |
| Small-size cut: stroke 16, nodes r 11.5 | Keeps the three ends apart at 16–24 px |
| Tail unchanged | It carries the ع reading (tail ends well past the head) |

Because the symbol changed slightly, the v0.3 blind test no longer covers it exactly. A v1 card set is provided (below).

## Files

| Folder | Contents |
|---|---|
| `svg/` | **42 SVGs**: genuine vector paths and circles only (no raster, no text, no fonts). Groups: `symbol-master`; `symbol-{3,ain}-{black,white,saffron}`; `symbol-{3,ain}-small-*`; `wordmark-{en,ar}-{black,white,reversed}`; `lockup-{en,ar}-{horizontal,stacked}-*`; `lockup-bilingual-{stacked,horizontal}-*`; `app-icon`, `app-icon-ar`, `app-icon-maskable`; `favicon`, `favicon-ar` |
| `png/` | **72 transparent PNGs**: every lockup and wordmark (400 or 200 px tall), symbols at 512 and 128 px, the small cut at 48/24/16 px, app icons at 1024/512/192/180 px, favicons at 48/32/16 px. The maskable icon is a solid full-bleed square by design. |
| `previews/` | Full presentation render and the v1 test-card render |
| `testing/` | `blind-reading-cards-v1.html`: cards K0–K6 for the v1 symbol. Use them with the unchanged protocol and results template in `../logo/testing/`, and write “v1” in the notes column. |
| `source/` | `build.py` (all SVGs), `export_png.sh` (PNGs), `build_presentation.py`, `build_test_cards.py` |

Colour suffixes:
- `black`: one-colour ink, for saffron, white and warm white backgrounds
- `white`: one-colour white
- `reversed`: saffron symbol with a white word, for ink backgrounds
- `saffron`: symbols only, for ink backgrounds

## Rebuild

```
python3 -I -B docs/brand/identity/logo-v1/source/build.py
sh docs/brand/identity/logo-v1/source/export_png.sh
python3 -I -B docs/brand/identity/logo-v1/source/build_presentation.py
python3 -I -B docs/brand/identity/logo-v1/source/build_test_cards.py
```

## Usage

- **Clear space:** ½ of the symbol's height on every side.
- **Minimum sizes:** horizontal lockup 24 px tall; symbol 16 px. Use the `-small` cut below 32 px.
- **Pairing:** the 3 symbol goes with Latin and LTR layouts, the ع symbol with Arabic and RTL layouts.
- **Don't:** put saffron on white, recolour outside the palette, stretch or rotate the mark, add effects, or place the symbol inside a circle or badge.

## Still needs human validation (before approval)

1. **The Arabic reading of the symbol.** Run the blind-reading test with at least 5 native readers from Egypt and Saudi Arabia, using the v1 cards. Nobody has tested it yet.
2. **The drawn Arabic wordmark.** It needs review by an Arabic type designer, especially the ص loop, the tooth spacing and the ب ending. Card K6 also checks it.
3. **Trademark search** on the symbol and both wordmarks.
4. **Production:** outline the strokes into filled shapes for print, and choose Pantone references.
