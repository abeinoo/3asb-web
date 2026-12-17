# CG-005: Branch lifecycle actions: the required reason and the refusal reasons are not in the contract

| Field | Value |
|---|---|
| **Bug ID** | `CG-005` |
| **Class** | API contract gap |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review; confirmed at runtime |
| **Affected endpoint** | `PATCH /api/v1/branches/{id}/deactivate` (`deactivateBranch`), `PATCH /api/v1/branches/{id}/reactivate` (`reactivateBranch`), `DELETE /api/v1/branches/{id}` (`deleteBranch`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 1017–1079 |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

- Local Work Pulse at the pinned commit, on the synthetic database `work_pulse_3asb_e2e`.
- Signed in as the synthetic owner, who holds `manage_branches`. Probe branches are created by the steps.

## Steps to reproduce

1. `PATCH /branches/<id>/deactivate` with body `{}`.
2. `DELETE /branches/<id>` with body `{}`.
3. `PATCH /branches/<id>/reactivate` on an active branch.
4. `PATCH /branches/<id>/deactivate` with `{"reason":"<reason>"}`, then the same request again.
5. `DELETE /branches/<id>` with `{"reason":"<reason>"}` on the branch just deactivated.

## Expected behavior

The contract should let a client:
- send `reason` where it is required;
- show the refusal next to the right field, or in the right place; and
- tell refusals apart, so it can offer the next step ("deactivate instead", "reload", "end the assignments
  first").

What it says:

```yaml
# 1017–1018 deleteBranch: "Permanently delete a never-used branch (manage_branches; reason required; audited)"
#            description: "A branch with history is refused (422 business_rule_violation) — deactivate it instead."
#            requestBody (optional): { reason: { type: string } }          # not required
# 1035–1036 deactivateBranch: "... reason required; not the last active branch; audited"
#            requestBody (optional): { reason: { type: string } }          # not required
#            responses: 200 401 403 404 409 422
# 1060–1061 reactivateBranch: "Reactivate a branch (manage_branches; audited)"
#            responses: 200 401 403 404 409                               # no 422
```

## Actual behavior

| Situation | Status, `error.code` | `details` | In the contract |
|---|---|---|---|
| No reason (deactivate, delete) | 422 `validation_failed`, "Enter a reason." | `[]`, no `field: "reason"` | Prose only. The schema says `reason` is optional |
| Already inactive (deactivate) | 409 `conflict`, "This location is already inactive." | `[]` | 409 is listed, but not its meaning |
| Already active (reactivate) | 409 `conflict`, "This location is already active." | `[]` | Same |
| Branch has history (delete) | 422 `business_rule_violation`, a long explanatory message | `[]` | Yes, in the description |
| Last active branch (deactivate, delete) | 422 `business_rule_violation` (from code) | `[]` | Prose ("not the last active branch") |
| Staff still assigned (deactivate) | 422 `business_rule_violation` (from code, `:active_assignments`) | `[]` | No |
| Location owns or is linked to a warehouse (delete) | 422 `business_rule_violation` (from code, `:warehouse_blocks_deletion`) | `[]` | No |
| Audit write failed (any) | 422 `business_rule_violation` (from code; see BB-002) | `[]` | No; reactivate lists no 422 |

The four `business_rule_violation` refusals carry no machine-readable sub-code. Only the localized message
tells them apart.

## Evidence (sanitized)

```text
PATCH /branches/<id>/deactivate {}            -> 422 {"error":{"code":"validation_failed","message":"Enter a reason.","details":[]}}
DELETE /branches/<id> {}                      -> 422 {"error":{"code":"validation_failed","message":"Enter a reason.","details":[]}}
PATCH /branches/<id>/reactivate (active)      -> 409 {"error":{"code":"conflict","message":"This location is already active.","details":[]}}
PATCH /branches/<id>/deactivate {reason}      -> 200 {"data":{"active":false,...}}
PATCH /branches/<id>/deactivate {reason}      -> 409 {"error":{"code":"conflict","message":"This location is already inactive.","details":[]}}
DELETE /branches/<id> {reason} (deactivated)  -> 422 {"error":{"code":"business_rule_violation","message":"This location has history (attendance, payroll, shifts, cash or financial records), so it cannot be permanently deleted. Deactivate it instead.","details":[]}}
PATCH /branches/<id>/reactivate {}            -> 200 (reason optional, as the code says)
```

Source: `Api::V1::BranchesController::LIFECYCLE_ERRORS` and the `OrganizationAccess::*Branch` services at the
pinned commit.

## Ruling out the frontend

A standalone Node script against local Rails, with synthetic data. No 3asb code was involved.

## Frontend impact

- **Reason field.** 3asb marks the reason as required in the deactivate and delete dialogs, because the
  summary says so. The server still decides. A refusal without `details` is shown as the dialog's error, not
  attached to the field, because 3asb will not invent the `field: "reason"` link.
- **Refusals.** 3asb shows the server's message for `business_rule_violation`, because only Rails knows which
  rule failed, and cannot offer the matching next step automatically. One exception is documented and is
  offered for any 422 `business_rule_violation` on delete: the description's "deactivate it instead".
- **409.** Treated as "this branch changed; reload", per architecture §5.3.
- **Language.** The messages come in the account's language, which can differ from the UI's (CG-008).

## Suggested backend investigation

- Mark `reason` as required in the request schemas of `deactivateBranch` and `deleteBranch`, and return
  `details: [{ field: "reason", code: "blank" }]` when it is missing.
- Add a stable sub-code to lifecycle refusals, for example `details: [{ code: "last_active_branch" }]` or
  `error.reason`, listed in the contract: `last_active_branch`, `active_assignments`, `has_history`,
  `warehouse_blocks_deletion`.
- Document what 409 means on these operations, and list 422 on `reactivateBranch` if it can occur.

## Acceptance criteria

- [ ] The regenerated types show `reason` as required for deactivate and delete.
- [ ] A missing reason returns a `details` entry with `field: "reason"`.
- [ ] Every lifecycle refusal has a documented, machine-readable reason, and the contract lists them.
- [ ] Every documented status matches what the operation can return.

## History

- 2026-12-16: opened as an API contract gap; the rows marked "from code" were read from source, the rest were
  confirmed at runtime on local Work Pulse with synthetic data.
