# Typography: draft v0.1 (for owner approval)

## Families

| Role | Family | Scripts | Licence (verified 2026-12-15) | Why |
|---|---|---|---|---|
| **Brand + UI** (display, headings, body) | **Readex Pro**, variable (`wght` 160–700, `HEXP` 0–100) | Arabic + Latin, designed together | SIL OFL (`google/fonts` `ofl/readexpro/METADATA.pb`) | One family for both scripts, so weight and rhythm match. Friendly geometric forms fit the round seal. Free for web, app and print, with no pageview limits. |
| **Figures** (amounts, tables, times, codes) | **IBM Plex Sans Arabic** | Arabic + Latin | SIL OFL (`ofl/ibmplexsansarabic/METADATA.pb`) | Readex Pro has **no tabular figures** (tested below). Plex's Latin digits are tabular, so columns of money line up. |

No monospace face is used for labels. The `frontend-design` skill flags mono labels as a generic tell. Plex covers code-like values (employee codes, receipt numbers) with tabular digits.

### Verified in a browser (headless Chrome, Google Fonts, 2026-12-15)

| Check | Readex Pro | IBM Plex Sans Arabic |
|---|---|---|
| Arabic letters, Arabic-Indic digits ٠–٩, separators ٬ ٫ | ✓ own glyphs | ✓ own glyphs |
| Tabular Latin digits (`tnum`) | **✗ proportional** | ✓ tabular |
| Tabular Arabic-Indic digits | **✗ proportional** | **✗ proportional** |
| New Saudi riyal sign U+20C1 | **✗ falls back to a system font** | **✗ falls back** |

**Consequences:**
1. **Use Latin digits (0–9) for amounts in product UI,** in both languages. This is common in Gulf and Egyptian business software, and it is the only way to get aligned columns with these fonts. Arabic-Indic digits are allowed in marketing and running Arabic text. **⚑ Decision T1:** approve this rule.
2. **The riyal symbol** must come from the official SAMA SVG as an inline icon, or be written as "SAR" / "ر.س", until a font with U+20C1 is chosen.

## Fallback stacks

```css
--font-brand:   "Readex Pro", "Segoe UI", "Noto Sans Arabic", "Noto Sans", system-ui, sans-serif;
--font-figures: "IBM Plex Sans Arabic", "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
```

## Type scale (rem, base 16 px; ratio ≈ 1.25)

| Token | Size | Weight | Line height Latin / Arabic | Tracking | Use |
|---|---|---|---|---|---|
| `display-1` | 64 / 4rem | 700 | 1.05 / 1.25 | −0.02em (Latin only) | Website hero |
| `display-2` | 48 / 3rem | 700 | 1.1 / 1.3 | −0.01em | Section heroes |
| `h1` | 36 / 2.25rem | 700 | 1.15 / 1.35 | 0 | Page titles |
| `h2` | 28 / 1.75rem | 600 | 1.2 / 1.4 | 0 | Section titles |
| `h3` | 22 / 1.375rem | 600 | 1.3 / 1.5 | 0 | Card titles |
| `body-lg` | 18 / 1.125rem | 400 | 1.5 / 1.75 | 0 | Lead text |
| `body` | 16 / 1rem | 400 | 1.5 / 1.75 | 0 | Default |
| `body-sm` | 14 / 0.875rem | 400 | 1.45 / 1.7 | 0 | Secondary, table cells |
| `label` | 13 / 0.8125rem | 600 | 1.3 / 1.5 | 0 | Buttons, chips, form labels |
| `figure-lg` | 32 / 2rem | 600 (Plex) | 1.1 | 0 | KPI numbers |

**Rules:**
- **Arabic gets more line height** (+0.2 to +0.25). The ascenders, descenders and dots need room.
- **Never letter-space Arabic.** Tracking breaks the joins.
- **No all-caps labels** in Latin. Arabic has no case, so caps make the two scripts look unequal. Use weight 600 for emphasis.
- **Weights in use: 400, 600, 700.** Light weights (under 300) are not used for UI text.
- **Line length:** 45–75 characters for Latin, 40–65 for Arabic (Arabic sets denser).
- **Mixed-direction text** (an English name in an Arabic sentence, or an amount): wrap the opposite-direction run in an isolate element (`<bdi>` or `dir="auto"`). Test every template in both directions.
- **Hard-coded names:** the Latin wordmark text in running copy is always lowercase "3asb". In Arabic copy, always write "عصب".

## Pairing with the logo

The wordmarks are drawn, not typeset. Readex Pro is chosen to sit next to them: it has round bowls, round terminals and a similar weight at 700. **Don't** set "3asb" in Readex as a substitute for the wordmark.
