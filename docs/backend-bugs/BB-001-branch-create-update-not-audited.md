# BB-001: Creating or editing a branch writes no audit entry, though the contract says it is audited

| Field | Value |
|---|---|
| **Bug ID** | `BB-001` |
| **Class** | Confirmed backend bug (the behaviour differs from the contract; the owner decides whether the code or the contract wording changes) |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | `POST /api/v1/branches` (`createBranch`), `PATCH /api/v1/branches/{id}` (`updateBranch`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 929–930 and 971–972 |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

- Local Work Pulse at the pinned commit, on the separate synthetic database `work_pulse_3asb_e2e`
  (`apps/web/e2e/README.md`).
- Signed in as the synthetic owner account.

## Steps to reproduce

1. `POST /api/v1/branches` with `{"branch":{"name":"<probe-name>","branch_type":"sales","address":"<street>"}}`
   and a valid `X-CSRF-Token`. Response: `201`.
2. `PATCH /api/v1/branches/<branch-id>` with `{"branch":{"address":null}}`. Response: `200`.
3. In the same database, count audit rows for branches:
   `select auditable_type, action, count(*) from audit_logs where auditable_type = 'Branch' group by 1, 2`.
4. As a second check: `DELETE /api/v1/branches/<branch-id>` with `{"reason":"<reason>"}`.

## Expected behavior

The summaries say both writes are audited:

```yaml
# openapi.yaml 929–930
operationId: createBranch
summary: Create a branch (manage_branches; OrganizationAccess::CreateBranch, audited)
# openapi.yaml 971–972
operationId: updateBranch
summary: Update a branch's attributes (manage_branches; OrganizationAccess::UpdateBranch, audited)
```

So step 3 should show a create entry and an update entry. `deleteBranch` refuses a branch "with history", and
`DeleteBranch#refusal_for` counts any `AuditLog` for the branch as history. So step 4 would then be refused
with `422 business_rule_violation`.

## Actual behavior

- Step 3 finds no audit row for the create or the update. The only `Branch` rows are `destroy` entries from
  deletions. `pending_audit_events`, `durable_audit_receipts` and `user_audit_logs` are empty too.
- Step 4 succeeds (`200`, `data: { id, deleted: true }`), because the branch has no audit history.
- Deactivation and reactivation are audited (`log_audit!` in `DeactivateBranch`, `ReactivateBranch`). After a
  deactivation, delete is refused as expected (see CG-005).

## Evidence (sanitized)

```text
POST /api/v1/branches                     -> 201 {"data":{"id":"<id-3>","name":"<probe-name>",...}}
PATCH /api/v1/branches/<id-3> address:null -> 200 {"data":{"address":null,...}}
DELETE /api/v1/branches/<id-3> reason      -> 200 {"data":{"id":"<id-3>","deleted":true},"meta":{}}

audit_logs where auditable_type = 'Branch':
  Branch | destroy | 2      (the two probe deletions; no create or update rows)
```

Source at the pinned commit: `app/services/organization_access/create_branch.rb` and `update_branch.rb` call no
`log_audit`. `update_branch.rb` rescues `AuditLoggable::AuditWriteFailed`, which suggests an audit was meant
to be written there.

## Ruling out the frontend

No 3asb code was involved. The requests came from a standalone Node script against local Rails, and the audit
table was read directly in the synthetic database.

## Frontend impact

- 3asb must not tell users that a branch change "is recorded in the audit history". Phase 3 copy avoids that
  claim until this is resolved.
- The delete dialog's prose ("only a branch that was never used can be deleted") is the backend's rule. 3asb
  shows the server's outcome and does not predict it.
- No workaround is needed in code.

## Suggested backend investigation

- Decide whether branch create and update should be audited. Branch geolocation (`latitude`, `longitude`,
  `radius_meters`) affects attendance check-in, so an audit trail seems intended.
- If yes: add `log_audit!` (fail-closed, like deactivate) to `CreateBranch` and `UpdateBranch`. Then check
  whether `DeleteBranch` should still count those entries as "history". Otherwise every created branch becomes
  undeletable.
- If no: remove "audited" from both summaries.

## Acceptance criteria

- [ ] The contract and the behaviour agree: either both writes produce an audit entry, or neither summary
      says "audited".
- [ ] The rule for which audit entries count as "history" for `deleteBranch` is stated in its description.

## History

- 2026-12-16: opened as a confirmed backend bug, reproduced on local Work Pulse with synthetic data.
