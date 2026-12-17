# 3asb / عصب Brand Identity: draft v0.1

| | |
|---|---|
| **Date** | 2026-12-15 |
| **Status** | **Draft for owner approval.** Nothing here is final until signed off below. **v0.3:** symbol A · Nodes is the owner-selected primary candidate (design direction only; see `identity/logo.md`). Refined A was approved for blind-reading testing (2026-12-15). **Logo system v1.0 release candidate** is in `identity/logo-v1/`, approved for blind-reading testing on 2026-12-15 (not final; Arabic reading unvalidated). Sign-off for A1 waits for review and the test results. |
| **Direction** | Khatm (ختم), "Everything adds up", approved 2026-12-15 (`brand-ideation.md`). It borrows Lights On's dark mode and Nuqta's grid discipline. |
| **Name** | 3asb / **عصب** (Arabic spelling confirmed by the owner, 2026-12-15) |
| **Skill** | `brand-identity` (five elements, stress test, sign-off), with `references/contrast-and-accessibility.md` |
| **Scope respected** | No React code. No changes to Work Pulse, the backend, the database or the APIs. |

## What's in this package

| Element | Spec | Files |
|---|---|---|
| Logo system | [`identity/logo.md`](identity/logo.md) | `identity/logo/*.svg`, `identity/logo/png/`, generator `identity/logo/source/build_logo.py`, preview `identity/logo/logo-sheet-preview.png` |
| Colour | [`identity/colors.md`](identity/colors.md) | Light and dark tokens, contrast, colour-blind simulation |
| Typography | [`identity/typography.md`](identity/typography.md) | Families, verified support, scale, Arabic rules |
| Imagery | [`identity/imagery.md`](identity/imagery.md) | Photography, illustration, AI-image policy |
| Iconography | [`identity/iconography/icons.md`](identity/iconography/icons.md) | 10 starter icons (`icon-*.svg`) |
| Motion | [`identity/motion.md`](identity/motion.md) | Tokens, the stamp moment, reduced motion |
| Applications | [`identity/applications/applications.html`](identity/applications/applications.html) | Website EN/AR, dashboard light/dark, mobile EN/AR, social, business card, small sizes. Preview: `applications-preview.png` |

## The identity in one page

- **Symbol: the seal.** A round stamp whose glyph reads **3** in Latin and, mirrored, **ع** in Arabic. The symbol sits on the start side of the reading direction and speaks that script.
- **Wordmarks.** Drawn, monoline and geometric. **3asb** and **عصب** share one baseline, x-height and stroke. The dot under ب is a tiny seal.
- **Colours.**
  - Saffron `#FFAD14` is the signature.
  - Ink `#1C1A17` carries text and marks.
  - Paper white is the main surface. Receipt `#F7F3EA` is for summary cards only.
  - Ledger Green is "approved". Brick is "needs attention".
  - Dark mode is Asphalt `#1E1D1B`.
  - The system contains no blue at all.
- **Type.**
  - **Readex Pro** (Arabic + Latin, OFL) for everything.
  - **IBM Plex Sans Arabic** (OFL) for figures, because Readex Pro has no tabular digits.
- **Brand moment.** The *stamp*: a 420 ms "thump" when an action is accepted. Nothing else animates for show.
- **Graphic language.** Round seals, receipt cards with a tear edge, ✓ and ! stamps, and a 2 px round-cap icon set.

## Verification done

| Check | Result |
|---|---|
| WCAG contrast, light and dark | All text pairs AA or better. Saffron is never used as text on light surfaces (1.9:1). See `colors.md`. |
| Colour blindness (Machado 2009) | Success and error are **confusable under protanopia (ΔE 13)**. Rule: always icon + word. |
| Typeface licences | Readex Pro and IBM Plex Sans Arabic are both SIL OFL, per their `google/fonts` METADATA (2026-12-15) |
| Real rendering (headless Chrome) | Arabic glyphs and Arabic-Indic digits ✓. **No tabular digits in Readex Pro.** **No U+20C1 riyal sign in either font.** |
| Logo legibility at small sizes | The favicon reads at 16 px and the seal at 20 px. The app icon was checked at 40 and 72 px and exported to 1024 px. |
| Mirroring | Lockups, seal, layout and directional icons all mirror in RTL (mockups 1b, 2b, 3) |
| Distance from Miro | No blue or navy. Saffron is ΔE 19.5 from Miro's yellow. The app icon is an Ink tile, not a yellow tile. No sticky notes. |

## Decisions needed for sign-off

| # | Decision | Recommendation |
|---|---|---|
| **A1** | Approve the logo concept (seal 3↔ع plus the drawn wordmarks) to go to professional refinement | Approve. The drafts are stroked SVGs and need type-designer refinement and outlining before production (`logo.md`, "Production hand-off"). |
| **A2** | Approve the colour system, including "no blue anywhere" | Approve |
| **A3** | Approve Readex Pro + IBM Plex Sans Arabic | Approve |
| **T1** | Latin digits (0–9) for amounts in product UI in both languages; Arabic-Indic allowed in marketing | Approve. It is the only way to get aligned money columns with these fonts. |
| **L1** | Favicon per locale (ع on Arabic pages) or one favicon | Per locale |
| **I1** | AI images for concepting only, never for published people or branch imagery | Approve |
| **D1** *(from Discovery)* | Brand promise against the frozen API | Still open. This identity shows **workforce moments only** (punch-in, shifts, requests). Cash and receipt imagery waits for the cash features to reach 3asb. |

## Known limitations (stated, not hidden)

- **The logo files are drafts drawn in code, not a designer's master art.** The geometry is deliberate and documented, but optical corrections, outlining and a native Arabic type review are still needed.
- **No Pantone matches, and the CMYK values are naive conversions.** Both need physical proofing before print.
- **No trademark search** has been done on the seal or the wordmarks.
- **The Arabic copy in the mockups is draft Egyptian dialect.** It needs native copywriting and a Gulf version.
- **No user testing.** Owner and staff reactions to the identity are untested; Discovery §12.5 interviews are still recommended.

## Next phase (after sign-off)

`brand-style-guide`: turn this package into the canonical guide, covering story, logo, colour, type, imagery, voice, applications, and dos and don'ts. Brand voice (`brand-voice`) is not installed. Voice can be drafted from Discovery §9–10 and the ideation copy, or the skill can be added.

---

**Sign-off:** *(pending owner approval of A1–A3, T1, L1, I1)*
