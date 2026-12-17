# CG-004: Deleting a department silently removes it from its employees; the contract says "nothing depends on" it

| Field | Value |
|---|---|
| **Bug ID** | `CG-004` |
| **Class** | API contract gap (the behaviour is deliberate in the model; the contract misdescribes it) |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review; confirmed at runtime |
| **Affected endpoint** | `DELETE /api/v1/departments/{id}` (`deleteDepartment`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 1193–1201 |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

- Local Work Pulse at the pinned commit, on the synthetic database `work_pulse_3asb_e2e`.
- Signed in as the synthetic owner. One department exists, and one synthetic employee is assigned to it.

## Steps to reproduce

1. `POST /api/v1/departments` with `{"department":{"name":"<dept-name>"}}`. Response: `201`.
2. `PATCH /api/v1/employees/<employee-id>` with `{"employee":{"department_id":<dept-id>}}`. Response: `200`, and
   `data.department` is `{ id: <dept-id>, name: <dept-name> }`.
3. `DELETE /api/v1/departments/<dept-id>`.
4. `GET /api/v1/employees/<employee-id>`.

## Expected behavior

```yaml
# openapi.yaml 1193–1194
operationId: deleteDepartment
summary: Delete a department nothing depends on (otherwise 422 — deactivate it instead)
```

A reader expects a department that still has employees to be refused with `422`.

## Actual behavior

- Step 3 succeeds: `200`, `data: { id: <dept-id>, deleted: true }`.
- Step 4 shows the employee's `department` is now `null`.
- `Department has_many :users, dependent: :nullify` explains this. Only evaluation templates and performance
  reviews block the delete (`restrict_with_error`). Employees do not.

## Evidence (sanitized)

```text
PATCH /api/v1/employees/<id-2> department_id=<id-1> -> 200 {"data":{...,"department":{"id":"<id-1>","name":"<dept-name>"}}}
GET   /api/v1/employees/<id-2>                       -> department: {"id":"<id-1>","name":"<dept-name>"}
DELETE /api/v1/departments/<id-1>                    -> 200 {"data":{"id":"<id-1>","deleted":true},"meta":{}}
GET   /api/v1/employees/<id-2>                       -> department: null
```

```ruby
# app/models/workforce/department.rb (pinned commit)
# nullify (not destroy) keeps employees intact if a department is ever hard-deleted;
# the normal lifecycle is soft-delete via #active.
has_many :users, dependent: :nullify
has_many :evaluation_templates, dependent: :restrict_with_error
has_many :performance_reviews,  dependent: :restrict_with_error
```

The Rails admin screen (`Admin::DepartmentsController#destroy`) behaves the same way, so this is the intended
behaviour, described incompletely.

## Ruling out the frontend

A standalone Node script made the requests against local Rails, using synthetic data only. No 3asb code was
involved.

## Frontend impact

- A user deleting a department in 3asb would unassign its employees without warning, if 3asb trusted the
  summary.
- Phase 3 plan (pending owner choice, see the plan's open decisions):
  - The delete dialog states plainly that employees in the department will no longer have one, and suggests
    deactivating instead.
  - Optionally, it shows the count from the documented `listEmployees?filter[department_id]=<id>&per_page=1`
    (`meta.pagination.total`), only when the user holds `view_employees`.
  - 3asb does not block the delete itself, because that rule belongs to Rails.

## Suggested backend investigation

- Correct the summary, for example: "Delete a department. Its employees are unassigned (department becomes
  null). Refused (422) while evaluation templates or performance reviews reference it. Deactivate it instead to
  keep assignments."
- Or, if unassigning is not wanted from the API, refuse with `422` while employees are assigned.
- Consider returning the number of unassigned employees in `data`. Today `data` is untyped (CG-001).

## Acceptance criteria

- [ ] The `deleteDepartment` description says what happens to assigned employees, and that matches the
      behaviour.
- [ ] If the behaviour changes to refusal, a request spec covers "department with employees → 422".

## History

- 2026-12-16: opened as an API contract gap; confirmed at runtime on local Work Pulse with synthetic data.
