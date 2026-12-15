# Project skill sources

Installed 2026-12-15 for the 3asb React web frontend (brand identity phase).
Each skill folder is an unmodified copy of upstream at the commit below
(verified with `diff -r`). The only additions are each MIT skill's `LICENSE`,
copied from its repository root so the notice travels with the copy.

| Skill | Repository | Path | Commit | Commit date | License |
|---|---|---|---|---|---|
| brand-discovery | https://github.com/rampstackco/claude-skills | skills/brand-discovery | 9d281db6e7a5c4a0084ba89c91633a07f5f7e42b | 2026-11-15 | MIT, (c) 2026 RampStack Co. |
| brand-ideation | https://github.com/rampstackco/claude-skills | skills/brand-ideation | 9d281db6e7a5c4a0084ba89c91633a07f5f7e42b | 2026-11-15 | MIT, (c) 2026 RampStack Co. |
| brand-identity | https://github.com/rampstackco/claude-skills | skills/brand-identity | 9d281db6e7a5c4a0084ba89c91633a07f5f7e42b | 2026-11-15 | MIT, (c) 2026 RampStack Co. |
| brand-style-guide | https://github.com/rampstackco/claude-skills | skills/brand-style-guide | 9d281db6e7a5c4a0084ba89c91633a07f5f7e42b | 2026-11-15 | MIT, (c) 2026 RampStack Co. |
| brandkit | https://github.com/Leonxlnx/imagegen-skills | skills/brandkit | beb16b0d0f4dae9a6f5cb04ea41e97b93a54ab8e | 2026-10-19 | MIT, (c) 2026 Leonxlnx |
| frontend-design | https://github.com/anthropics/skills | skills/frontend-design | c82f95bc9d46711013adb11f692bcd915f559ce0 | 2026-12-04 | Apache-2.0 (LICENSE.txt shipped in the skill) |

## SKILL.md checksums (sha256, first 16 hex)

| Skill | sha256 |
|---|---|
| brand-discovery | 1826d52344ec219b |
| brand-ideation | af477efaf396388b |
| brand-identity | 91dc7f2acc3a0ad5 |
| brand-style-guide | e5de2c8ff359f2c6 |
| brandkit | 9584a127e535c90b |
| frontend-design | d91970639e9f5c37 |

## Updating

Do not edit these folders in place. To update, fetch the new upstream commit,
review the diff, replace the folder, and update this table. Put any 3asb-specific
guidance in a separate project skill or in CLAUDE.md, not in the vendored copies.

## Notes from inspection

- All six skills are Markdown only: no scripts, hooks, `allowed-tools`, or network calls.
- The rampstack `README.md` files are upstream CI stubs that link to openaddict.com. They are kept as shipped.
- The rampstack skills mention sibling skills that are not installed here (`creative-brief`,
  `brand-voice`, `usability-testing`, `journey-mapping`, `seo-competitor`, `content-strategy`,
  `design-standards`, `design-system`). Those mentions are routing hints only.
- `brandkit` produces image-generation prompts and boards. It needs an image-generation tool,
  which Claude Code does not include.
