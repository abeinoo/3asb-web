# CG-003: The contract does not list permission names or which operation needs which

| Field | Value |
|---|---|
| **Bug ID** | `CG-003` |
| **Class** | API contract gap |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | `GET /api/v1/me` (`getMe`), field `access.permissions`; and every operation's authorization |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 148–155 (`MeContext.access`), list-operation summaries |
| **Found** | 2026-12-16, while building permission-driven navigation (Phase 2) |

## Preconditions

None. This is a finding from reading the contract. The runtime `/me` response was also checked (see Evidence).

## Steps to reproduce

1. In `openapi.yaml`, read `MeContext.access.permissions`: `{ type: array, items: { type: string } }`, with no
   `enum` and no list of values anywhere in the contract.
2. Look for which permission each operation needs. There is no `x-permission` or similar field. Some list
   operations name permissions in their summary, for example `listBranches` "(manage_branches)". Others say only
   "in the caller's scope".

## Expected behavior

A client that hides what a user cannot use (architecture §6.3: a UI hint only; Rails authorizes every request)
can read from the contract:
- the permission names `/me` can return, and
- which permission or permissions gate each operation, or that an operation is open to every signed-in user and
  scoped by Rails.

## Actual behavior

- Permission names exist only in Work Pulse source (`OrganizationAccess::PermissionRole::PERMISSION_GROUPS`).
  The contract treats them as free strings.
- The operation-to-permission mapping appears only in prose summaries, and only for some operations.

## Evidence (sanitized)

- `openapi.yaml` 152: `permissions: { type: array, items: { type: string }, description: Effective permissions (an owner holds every permission). }`
- List summaries at the pinned commit, which is all 3asb navigation uses (`apps/web/src/navigation/sections.ts`):
  - names a permission: `listBranches` (manage_branches), `listDepartments` (manage_evaluation_templates or
    manage_settings), `listJobTitles` (manage_employees or manage_settings), `listHolidays` (manage_holidays),
    `listEmployees` (view_employees, otherwise only the caller);
  - scope only: `listAttendanceRecords`, `listEmployeeRequests`, `listAdvances`, `listAdjustments`,
    `listPayrollPeriods` ("in the caller's scope" or "visible to the caller"), `listShifts` ("any authenticated
    user").
- Runtime, 2026-12-16, local Work Pulse with synthetic accounts: a staff user with no Permission Role gets
  `access.permissions: []`. A role with only `manage_branches` gets that one name. The owner gets the full
  list. This matches the summaries above.

## Ruling out the frontend

This is a contract finding. 3asb reads `access.permissions` from the unmodified vendored types and does not
derive anything from role names.

## Frontend impact

- Navigation follows only what the summaries say (`sections.ts` quotes each one, and a test checks the quote
  contains every permission it uses). For scope-only operations, the section is shown to every signed-in user,
  and Rails returns what that user may see. A staff user may therefore see "Payroll" and find it empty.
- A renamed or retired permission in Work Pulse would not fail any 3asb typecheck. The navigation item would
  silently disappear.
- Phases 3 and 4 need the same information for buttons (create, approve, pay). Without it, 3asb either shows
  actions that Rails will refuse with 403, or would have to copy authorization rules from Rails source, which
  FD-23 and FD-25 forbid.

## Suggested backend investigation

- Publish the permission catalogue in the contract, for example an `enum` on `access.permissions` items
  generated from `PERMISSION_GROUPS`, excluding `RETIRED_PERMISSIONS`.
- Add a machine-readable extension per operation, for example `x-permissions: { any_of: [manage_branches] }` or
  `x-permissions: scoped`, generated from the policies or kept beside them, with a spec that keeps it in step.

## Acceptance criteria

- [ ] The regenerated `schema.d.ts` types `access.permissions` as a union of names, so a renamed permission
      fails the 3asb typecheck.
- [ ] Every operation states its permission requirement, or that it is scoped, in a machine-readable field.
- [ ] 3asb can derive navigation and action visibility from the contract alone; `sections.ts` stops quoting
      summaries.

## History

- 2026-12-16: opened as an API contract gap.
- 2026-12-16 (Phase 3 discovery): the Organization write operations show the same gap. `createDepartment`,
  `getDepartment`, `updateDepartment`, `deleteDepartment`, `createJobTitle`, `updateJobTitle`, `createHoliday`,
  `updateHoliday` and `deleteHoliday` name no permission. Only their list operations do. At the pinned commit,
  the policies use the list permission for every action (`DepartmentPolicy`, `JobTitlePolicy`,
  `HolidayPolicy`). 3asb shows write actions only to users who can see the list, and handles a 403 on a
  write as "not allowed" (plan §5).
  - Runtime: the synthetic account holding only `manage_branches` gets `403 forbidden` on `listDepartments`
    and `listHolidays`.
  - Across the whole contract, 97 of 132 operation summaries name no permission
    (`docs/architecture/api-capability-matrix.md`).
