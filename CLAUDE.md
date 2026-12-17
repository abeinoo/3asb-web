# 3asb web: project rules

3asb (عصب) web frontend. The Phase 1 foundation (`packages/api`, `core`, `i18n`, `tokens`) and the Phase 2
React web shell (`apps/web`: session, shell, navigation, states) are built and approved. Phase 3 (Organization) is
planned in `docs/architecture/phase-3-organization-plan.md` and awaits owner approval: do not implement it, or
start workforce screens, until approved.

## The brand is the source of truth

- Read the brand documentation before any UI work: `docs/brand/brand-identity.md` first, then
  `docs/brand/identity/` (`colors.md`, `typography.md`, `motion.md`, `iconography/icons.md`,
  `imagery.md`, `logo.md`, `logo-v1/README.md`).
- Approval status is whatever the status line at the top of each document says. Today the
  Khatm direction is approved. The identity documents are drafts awaiting sign-off, and logo
  v1.0 is approved for blind-reading testing only. Never describe a draft as final.
- Use the colours, fonts, type scale, motion tokens, icons and logos those documents define.
  Do not invent new brand colours, fonts, logos or visual directions, including "temporary" ones.
- Ask before changing an approved or draft design token or anything in `docs/brand/`.

## Brand skills and UI skills

| Responsibility | Skills | Decides |
|---|---|---|
| Brand | `brand-discovery`, `brand-ideation`, `brand-identity`, `brand-style-guide`, `brandkit` | Positioning, name, logo, palette, type families, imagery, motion character |
| UI engineering | `better-*`, `build-design`, `frontend-design` | How the approved brand is implemented: tokens in code, layout, rendering, accessibility, motion values |

UI skills implement the brand. They do not redefine it. Where a UI skill's default conflicts with
the brand docs, the brand docs win:

- `better-colors`: use the palette and roles in `colors.md`. Do not generate a new palette. Contrast
  checks and token naming are fine; report a failing pair rather than changing the colour.
- `better-typography`: use Readex Pro and IBM Plex Sans Arabic as `typography.md` assigns them, with
  its scale. Do not suggest `system-ui` or another family as a replacement.
- `better-motion`: use the durations and easings in `motion.md`. The stamp animation is reserved for
  the moments listed there.
- `frontend-design`: the aesthetic direction is already chosen (Khatm), so skip its direction step.
- `better-writing`: draft Arabic copy needs native review. Do not present it as final.

## Bilingual: Arabic RTL and English LTR are equal

- Every screen must work in Arabic (`dir="rtl"`) and English (`dir="ltr"`). Neither is a
  translation pass added later.
- Use logical CSS properties (`margin-inline-start`, `text-align: start`). Use physical left and
  right only for physical geometry.
- Check Arabic-Indic digits, tabular figures and currency rendering per `typography.md`.

## Implementation rules

- Follow the existing design tokens and component conventions. Once code exists, reuse its tokens
  and components before adding new ones.
- Accessibility (WCAG 2.2 AA) and responsive behaviour are required, not optional polish.
- Do not add dependencies that are not needed. Ask before adding any.
- Do not modify the backend, database or APIs from this repository.

## 3asb and Work Pulse (permanent, FD-25)

- 3asb is the product and frontend brand. Work Pulse is the Rails backend and keeps its name. Never rename or
  modify the Work Pulse repository from here.
- Work Pulse owns auth, permissions, business rules, calculations, validation and the API contract. The
  frontend calls only documented endpoints through the pinned client in `packages/api`, never assumes
  undocumented fields, and never duplicates backend business logic.
- Report suspected backend bugs and contract gaps in `docs/backend-bugs/`, following its README and
  `TEMPLATE.md` (FD-26). Do not fix the backend, and do not patch the client or types to hide a defect.
  Evidence must be sanitized and must never come from production.

## When to run which skill

- `afk` and `upskill`: only when the user asks for them by name.
- `interface-review`, `viewport-audit`, `break`, `variant`, `state-machine`, `explain-interface`:
  run them when the work calls for them, not on every task. They are user-invoked
  (`disable-model-invocation`), so suggest the slash command when one would help.
- `viewport-audit` saves screenshots to `~/Desktop` by default. Point it at a folder in the project
  or the scratchpad instead.

## Vendored skills

Skills in `.claude/skills/` are unmodified upstream copies. Provenance is in
`.claude/skills/SOURCES.md` and `skills-lock.json`. Do not edit them in place. Put 3asb-specific
guidance here.
