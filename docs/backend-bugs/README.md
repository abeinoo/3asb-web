# Backend bugs and API contract gaps

This folder holds reports on the Work Pulse backend, written during 3asb frontend work. The owner reviews them
and moves the approved ones into the Work Pulse repository. Nothing here changes Work Pulse.

## Rules

- This repository is for the 3asb frontend only. Never change Work Pulse from here: no Rails code, schema,
  migration, API implementation or business logic.
- The pinned API client (`packages/api`, see `SOURCE.json`) and the OpenAPI contract at that commit are the
  source of truth. Never invent endpoints or rely on fields the contract does not document.
- Never patch the vendored client, the schema or a local type to hide a backend defect. The workaround, if any,
  is written in the report and in the code that uses it.
- Evidence is sanitized: no credentials, cookies, CSRF tokens, personal data or production data. Use local
  development data, and replace identifiers with placeholders such as `<employee-id>`.
- Never use production to reproduce a bug.

## Classification

Each finding has exactly one of these classes. The class can change as evidence arrives; record why in the
report's history.

| Class | Meaning | ID | Where |
|---|---|---|---|
| **Confirmed backend bug** | Reproduced against a local Rails at the pinned commit; the response differs from the contract, and frontend code is ruled out | `BB-NNN` | This folder, `Status: Confirmed` |
| **Suspected backend bug** | Seen or reasoned from code, but not yet reproduced, or frontend causes not yet ruled out | `BB-NNN` | This folder, `Status: Suspected` |
| **API contract gap** | The backend may behave as designed, but the contract is incomplete, ambiguous or wrong, so a client cannot rely on it | `CG-NNN` | This folder |
| **Frontend bug** | The cause is in 3asb code. Fixed in this repository | `FB-NNN` | Listed below only when a report was opened as a backend bug and then reclassified, so the trail stays visible |

A `BB` report moves from Suspected to Confirmed only with a reproduction. IDs are never reused.

## Workflow

1. **Rule out the frontend.** Reproduce with the smallest request, for example `curl` against local Rails, or
   the vendored client in a test, so 3asb UI code is out of the path.
2. **Compare with the contract.** Quote the operation from `openapi.yaml` (and `conventions.md` when it
   applies) at the pinned commit.
3. **Record** the endpoint, method, preconditions, request, expected response, actual response and the steps.
4. **Write the report** from [`TEMPLATE.md`](TEMPLATE.md) as `<ID>-<short-slug>.md`, and add it to the index below.
5. **Do not fix the backend.** Where the frontend needs a workaround, keep it small, mark it in code with the
   report ID (`// Workaround: BB-003`), and remove it when the backend fix lands.
6. **Hand-off.** The owner reviews the report and moves it into Work Pulse. Record that in the report's status line
   (`Transferred <date>, <Work Pulse reference>`).

## Severity

| Severity | Meaning |
|---|---|
| **Critical** | Data loss, data exposure, a security or tenant-isolation failure, or wrong money |
| **High** | A core flow cannot be completed, with no workaround |
| **Medium** | A flow works only with a frontend workaround, or a feature cannot be built on the contract as written |
| **Low** | Cosmetic, misleading documentation, or a minor inconsistency |

## Index

Pinned contract: Work Pulse `0237bbfb7e5f8993ec21abd6b9f671ac6cfb6580` (from 2026-12-18, FD-34; before that
`c59055c0a27f3abce432bc0955e86ea8706cb759`, which the earlier reports cite).

### Confirmed backend bugs

| ID | Title | Severity | Status |
|---|---|---|---|
| [BB-001](BB-001-branch-create-update-not-audited.md) | Creating or editing a branch writes no audit entry, though the contract says it is audited | Medium | Open, awaiting owner review |

### Suspected backend bugs

| ID | Title | Severity | Status |
|---|---|---|---|
| [BB-002](BB-002-branch-write-failures-reported-as-rule-violations.md) | Branch write failures are reported as business-rule refusals, not server errors | Low | Open, awaiting owner review; from code reading |

### API contract gaps

| ID | Title | Severity | Status |
|---|---|---|---|
| [CG-001](CG-001-untyped-standard-success-payloads.md) | 34 operations return success data the contract leaves untyped | Medium | Open, awaiting owner review |
| [CG-002](CG-002-csrf-refusal-shares-forbidden-code.md) | A CSRF refusal cannot be told apart from a permission refusal; logout's 403 is undocumented | Low | Open, awaiting owner review; confirmed at runtime |
| [CG-003](CG-003-permission-names-not-in-contract.md) | The contract does not list permission names or which operation needs which | Medium | Open, awaiting owner review; extended in Phase 3 discovery |
| [CG-004](CG-004-department-delete-unassigns-employees.md) | Deleting a department silently removes it from its employees; the contract says "nothing depends on" it | Medium | Open, awaiting owner review; confirmed at runtime |
| [CG-005](CG-005-branch-lifecycle-reason-and-refusals-undocumented.md) | Branch lifecycle actions: the required reason and the refusal reasons are not in the contract | Medium | Open, awaiting owner review; confirmed at runtime |
| [CG-006](CG-006-branch-input-cannot-clear-optional-fields.md) | The branch input schema cannot clear an optional field, and its defaults are undocumented | Low | Open, awaiting owner review; confirmed at runtime |
| [CG-007](CG-007-organization-list-and-meta-details-undocumented.md) | Organization lists: sort values, search limits and `meta.year` are prose or missing; one undocumented status | Low | Open, awaiting owner review; partly confirmed at runtime |
| [CG-008](CG-008-api-messages-follow-account-locale-not-ui.md) | API messages follow the account's language; a client cannot ask for the language it shows | Medium | Open, awaiting owner review |
| [CG-009](CG-009-phone-login-formats-undocumented.md) | Accepted phone formats are undocumented, and only Egyptian mobiles match across formats | Medium | Open, awaiting owner review; confirmed at runtime for Egypt |
| [CG-010](CG-010-otp-failure-reasons-partly-undocumented.md) | One-time-code failure reasons are only partly in the contract | Low | Open, awaiting owner review; partly confirmed at runtime |
| [CG-011](CG-011-no-api-for-phone-first-otp-sign-in.md) | No API for phone-first sign-in with one-time-code verification and account resolution | High | Open; was waiting for Work Pulse (spec written); re-checked at `6f79bde6` 2026-12-21, still missing; owner approved sign-in by phone code only and CG-011-D1…D5 2026-12-21 (APPROVED); D1 and D2 superseded 2026-12-22 (FD-47); implemented and merged 2026-12-22 (Work Pulse #293–#297 and #299, 3asb PR #12); closure awaits owner |
| [CG-012](CG-012-account-outcome-next-steps-untyped.md) | Account outcomes' `next_steps` are described in prose but missing from the error schema | Low | Open, awaiting owner review |
| [CG-013](CG-013-phone-sign-in-origin-refusal-undistinguishable.md) | Phone sign-in refuses the 3asb origin, and the 403 does not say why | High | Open; production origin fixed in Work Pulse PR #300 (not deployed); dev origin and reason code await owner |

### Frontend bugs (reclassified from a backend report)

None.

The security findings on the public Work Pulse repository (2026-12-16) were reported to the owner separately
and are not tracked here.
