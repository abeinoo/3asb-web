# Colour system: draft v0.1 (for owner approval)

> Values were computed on 2026-12-15:
> - Contrast uses the WCAG 2.1 relative-luminance formula.
> - CMYK is a naive device-independent conversion, for **reference only**. Ask the printer for proofs.
> - Pantone is not yet matched. It needs physical swatch matching before any print run.

## Roles

| Role | Token | HEX | Use |
|---|---|---|---|
| **Primary (signature)** | `saffron` | `#FFAD14` | The seal, highlights, the *one* thing that needs action now. **Never text on light backgrounds.** |
| **Primary (text and ink)** | `ink` | `#1C1A17` | Text, the seal ring and glyph, primary buttons |
| **Surface** | `paper` | `#FFFFFF` | Default light background (80% of the UI) |
| **Surface (receipt)** | `receipt` | `#F7F3EA` | Summary and "receipt" cards only. Never a full-page background. |
| **Approved / success** | `ledger-green` | `#1E7A50` | The "approved" stamp, success states |
| **Attention / error** | `brick` | `#B9402A` | Shortage, error, destructive confirmation |
| **Warning** | `saffron-deep` on `saffron-tint` | `#8A5A00` / `#FFF1D6` | Pending, needs review |
| **Info** | `ink` on `neutral-100` | | Neutral information. There is **no blue** in the system, by design (distance from Miro). |

### Full values

| Token | HEX | RGB | HSL | CMYK (ref.) |
|---|---|---|---|---|
| `saffron` | `#FFAD14` | 255, 173, 20 | 39° 100% 54% | 0 32 92 0 |
| `saffron-deep` | `#8A5A00` | 138, 90, 0 | 39° 100% 27% | 0 35 100 46 |
| `saffron-tint` | `#FFF1D6` | 255, 241, 214 | 40° 100% 92% | 0 5 16 0 |
| `ink` | `#1C1A17` | 28, 26, 23 | 36° 10% 10% | 0 7 18 89 |
| `paper` | `#FFFFFF` | 255, 255, 255 | 0° 0% 100% | 0 0 0 0 |
| `receipt` | `#F7F3EA` | 247, 243, 234 | 42° 45% 94% | 0 2 5 3 |
| `ledger-green` | `#1E7A50` | 30, 122, 80 | 153° 61% 30% | 75 0 34 52 |
| `green-tint` | `#E3F1EA` | 227, 241, 234 | 150° 33% 92% | 6 0 3 5 |
| `brick` | `#B9402A` | 185, 64, 42 | 9° 63% 45% | 0 65 77 27 |
| `brick-tint` | `#FBEEEB` | 251, 238, 235 | 11° 67% 95% | 0 5 6 2 |

### Neutrals (warm, matched to Ink)

| Token | HEX | Use |
|---|---|---|
| `neutral-50` | `#FAF8F4` | Page wash, table stripes |
| `neutral-100` | `#F2EFE9` | Info backgrounds, hover |
| `neutral-200` | `#E4E0D8` | Dividers (decorative only) |
| `neutral-300` | `#CFCAC1` | Disabled fills |
| `neutral-400` | `#ABA59C` | Placeholder icons (decorative only; 2.4:1) |
| `neutral-500` | `#86807A` | **Form borders and meaningful icons** (3.9:1, passes the 3:1 UI rule) |
| `neutral-600` | `#6A655E` | Secondary text (5.8:1) |
| `neutral-700` | `#4E4A45` | Strong secondary text |
| `neutral-800` | `#34312D` | Headings on tinted surfaces |
| `ink` | `#1C1A17` | Primary text |

### Dark mode (borrowed from "Lights On")

| Token | HEX | Use |
|---|---|---|
| `asphalt` | `#1E1D1B` | Page background |
| `asphalt-raised` | `#2A2926` | Cards, panels |
| `asphalt-line` | `#3D3B37` | Dividers (decorative) |
| `fog` | `#D9D6CF` | Primary text |
| `fog-muted` | `#A8A49C` | Secondary text |
| `saffron` | `#FFAD14` | Same signature colour. It works as text on dark (9.0:1). |
| `ledger-green-dark` | `#4CC38A` | Success on dark |
| `brick-dark` | `#FF7A5C` | Error on dark |

## Contrast (WCAG 2.1)

| Pairing | Ratio | Result |
|---|---|---|
| `ink` on `paper` | 17.36:1 | AAA |
| `ink` on `receipt` | 15.68:1 | AAA |
| `ink` on `saffron` | 9.29:1 | AAA: primary button and highlight text |
| `ink` on `saffron-tint` | 15.55:1 | AAA |
| `saffron` on `paper` | 1.87:1 | **Fail: never text** |
| `saffron-deep` on `paper` | 5.93:1 | AA |
| `saffron-deep` on `saffron-tint` | 5.31:1 | AA |
| `ledger-green` on `paper` | 5.31:1 | AA |
| `ledger-green` on `green-tint` | 4.56:1 | AA |
| `paper` on `ledger-green` | 5.31:1 | AA |
| `brick` on `paper` | 5.48:1 | AA |
| `brick` on `brick-tint` | 4.84:1 | AA |
| `paper` on `brick` | 5.48:1 | AA |
| `neutral-600` on `paper` | 5.78:1 | AA |
| `neutral-500` on `paper` | 3.90:1 | UI components and large text only |
| `fog` on `asphalt` | 11.61:1 | AAA |
| `fog` on `asphalt-raised` | 10.02:1 | AAA |
| `fog-muted` on `asphalt-raised` | 5.86:1 | AA |
| `saffron` on `asphalt` / `asphalt-raised` | 9.01:1 / 7.79:1 | AAA |
| `asphalt` on `saffron` | 9.01:1 | AAA |
| `ledger-green-dark` on `asphalt-raised` | 6.57:1 | AA |
| `brick-dark` on `asphalt-raised` | 5.67:1 | AA |
| `ledger-green` / `brick` on `asphalt` | 3.17:1 / 3.07:1 | **Not for text in dark mode.** Use the `-dark` variants. |

## Colour blindness

The pairs were simulated with the Machado (2009) matrices at full severity. Differences are CIE76 ΔE; above 40 is easy to tell apart.

| Pair | Normal | Deuteranopia | Protanopia | Tritanopia |
|---|---|---|---|---|
| ledger-green / brick (success vs error) | 88 | 31 | **13** | 101 |
| ledger-green-dark / brick-dark | 98 | 29 | **15** | 108 |
| saffron / ledger-green-dark | 89 | 62 | 49 | 85 |
| saffron / brick | 57 | 46 | 57 | 41 |

**Rule:** success and error **must never rely on colour alone**. Every status carries an icon (✓ seal / ! mark) and a
word ("Accepted", "Short 50"). This is already the pattern in the applications.

## Usage hierarchy and pairings

- **Proportions on a typical screen:**
  - Paper and neutrals about 80%
  - Ink about 15%
  - Saffron about 4%
  - Green and brick about 1%, as status only
- **One Saffron moment per view.** Saffron marks the single most important thing, such as the next action or the branch that needs you. Two Saffron elements competing is a misuse.
- **Allowed pairings:**
  - Ink + Saffron
  - Ink + Paper or Receipt
  - Saffron seal on Asphalt
  - Status colour + its own tint
- **Forbidden pairings:**
  - Saffron text on any light surface
  - Green next to brick without icons
  - Receipt as a full-page background (it turns into the generic "AI cream" look)
  - Any blue
