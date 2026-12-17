# BB-002: Branch write failures are reported as business-rule refusals, not server errors

| Field | Value |
|---|---|
| **Bug ID** | `BB-002` |
| **Class** | Suspected backend bug (from code reading; not reproduced) |
| **Severity** | Low |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | `PATCH /api/v1/branches/{id}` (`updateBranch`), `PATCH /api/v1/branches/{id}/deactivate` (`deactivateBranch`), `PATCH /api/v1/branches/{id}/reactivate` (`reactivateBranch`), `DELETE /api/v1/branches/{id}` (`deleteBranch`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/conventions.md` §4 (error codes); `openapi.yaml` 1060–1079 (`reactivateBranch`) |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

A branch write whose service fails for a reason that is not a business rule. Examples: the fail-closed audit
entry cannot be written (`AuditLoggable::AuditWriteFailed`), or renaming the warehouse a location owns fails
(`BranchProvisioning::Failed`).

## Steps to reproduce

Not reproduced. Forcing an audit-write failure needs a fault injected into Work Pulse, which is out of bounds
for this repository. The finding comes from the code at the pinned commit:

1. `DeactivateBranch`, `ReactivateBranch` and `DeleteBranch` return `error: :failed` when the audit write fails.
   `UpdateBranch` returns `:failed`, or `:warehouse_rename_failed`.
2. `Api::V1::BranchesController#respond_with` maps errors through `LIFECYCLE_ERRORS.fetch(result.error,
   :business_rule_violation)`. Neither `:failed` nor `:warehouse_rename_failed` is in that table.
3. So these failures are answered with `422 business_rule_violation`.

## Expected behavior

`conventions.md` §4: `business_rule_violation` (422) is "a failed service Result" for a rule, and
`internal_error` (500) is for "any other exception". The holiday endpoints treat the same cause, an audit
write failure, as `500 internal_error`. Their contract documents that response (`openapi.yaml` 1338–1398:
"fails closed when the audit entry cannot be written").

## Actual behavior (from code)

- An audit write failure on a branch write produces `422 business_rule_violation`, with the localized message
  `admin.branches.lifecycle.errors.failed`.
- `reactivateBranch` documents no 422 at all (`200 401 403 404 409`), but can return this one.

## Evidence (sanitized)

```ruby
# app/controllers/api/v1/branches_controller.rb (pinned commit)
LIFECYCLE_ERRORS = { reason_required: :validation_failed, already_active: :conflict,
                     already_inactive: :conflict, last_active_branch: :business_rule_violation,
                     has_history: :business_rule_violation }.freeze
...
code = LIFECYCLE_ERRORS.fetch(result.error, :business_rule_violation)

# app/controllers/api/v1/holidays_controller.rb, same situation
# :audit_failed — the change was rolled back because its audit entry could not be written
render_api_error(:internal_error)
```

## Ruling out the frontend

Code reading only; no 3asb code is involved. It stays Suspected until a Work Pulse spec or a fault-injection
test reproduces it.

## Frontend impact

- 3asb treats `business_rule_violation` as final: it shows the server's message with no retry button. It
  treats `internal_error` as retryable. A transient audit failure on a branch would therefore show no retry,
  although trying again might succeed.
- No workaround. 3asb will not guess from message text which 422s are really server failures.

## Suggested backend investigation

- Add `failed: :internal_error` (and decide on `warehouse_rename_failed`) to `LIFECYCLE_ERRORS`, matching the
  holiday endpoints. Alternatively, document in the contract that a branch 422 can mean "nothing was saved,
  try again".
- Add `422` (or `500`) to `reactivateBranch`'s documented responses.

## Acceptance criteria

- [ ] An audit-write failure on any branch write returns the same code as on holiday writes, and the contract
      lists that response for every branch write.
- [ ] A request spec covers the failure path for at least one branch lifecycle action.

## History

- 2026-12-16: opened as a suspected backend bug, from code reading.
