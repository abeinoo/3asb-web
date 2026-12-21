# Work Pulse API capability matrix

**Status:** Draft, for Phase 3 planning (2026-12-16). Generated from the pinned contract, then annotated.

| | |
|---|---|
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` (132 operations) |
| **Generated client** | `packages/api/src/schema.d.ts` (byte copy; `npm run api:check`) |
| **How it was built** | A read-only script listed every operation's tag, method, path, `x-contract`, paging parameters, the permission named in its summary and its documented status codes. Notes and planned phases were added by hand. |
| **Replaces** | The domain counts in `frontend-architecture.md` §2.2 stay as the summary; this file is the per-operation view |

Columns:
- **Contract**: `standard` (envelope with `error.code`, `meta`, `request_id`) or `legacy` (architecture §2.3).
- **Paged**: the operation accepts `page` / `per_page`. Standard lists return the full list unless one of them is sent.
- **Permission in summary**: the permission named in the operation summary. This is prose, not a schema (CG-003). "–" means none is named.
- **Notes**: backend reports in `docs/backend-bugs/`. "CG-001" means the success `data` is untyped.

## Summary by domain

| Domain | Operations | Standard | Reads | Writes | Untyped success data (CG-001) | 3asb phase |
|---|---|---|---|---|---|---|
| Authentication | 24 | 1 | 3 | 21 | 21 | Phase 2; Later (needs `features.otp`); Native (blocked, FD-13/14) |
| Organization | 23 | 23 | 6 | 17 | 3 | **Phase 3**; Not used |
| Employees | 7 | 7 | 2 | 5 | 0 | Phase 4 |
| Attendance | 10 | 3 | 3 | 7 | 2 | Phase 4 |
| Devices | 1 | 0 | 0 | 1 | 0 | Not planned (device realm) |
| Employee requests | 6 | 0 | 2 | 4 | 0 | Phase 4 |
| Requests | 3 | 3 | 1 | 2 | 3 | Phase 4 |
| Payroll | 31 | 11 | 7 | 24 | 4 | Phase 4 |
| Advances | 2 | 2 | 2 | 0 | 1 | Phase 4 |
| Shifts | 17 | 0 | 5 | 12 | 0 | Phase 4 |
| Salary | 5 | 0 | 2 | 3 | 0 | Phase 4 |
| Reports | 3 | 0 | 3 | 0 | 0 | Phase 4 |
| **Total** | **132** | **50** | **36** | **96** | **34** | |

Not in the API at all (unchanged since architecture §2.2): cash and till, finance, inventory, laundry, performance,
notifications, password reset. These stay as links to the Rails pages (FD-19), not 3asb screens.

## Authentication

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `loginWithSession` | POST | `/auth/login` | legacy | – | – | 200 400 401 403 429 | Phase 2 | – |
| `getCsrfToken` | GET | `/auth/csrf` | standard | – | – | 200 | Phase 2 | CG-001 |
| `logoutSession` | DELETE | `/auth/logout` | legacy | – | – | 200 401 | Phase 2 | – |
| `resolveRegistrationLink` | POST | `/registration_links/resolve` | legacy | – | – | 200 404 429 | Later (needs `features.otp`) | CG-001 |
| `createRegistrationRequest` | POST | `/registration_requests` | legacy | – | – | 202 404 422 429 | Later (needs `features.otp`) | CG-001 |
| `resendRegistrationCode` | POST | `/registration_requests/resend` | legacy | – | – | 202 422 429 | Later (needs `features.otp`) | CG-001 |
| `getRegistrationChallengeStatus` | POST | `/registration_requests/status` | legacy | – | – | 200 422 429 | Wired: the join code step polls it (FD-43) | – |
| `verifyRegistrationRequest` | POST | `/registration_requests/verify` | legacy | – | – | 202 422 429 | Later (needs `features.otp`) | CG-001 |
| `startActivation` | POST | `/auth/activation` | legacy | – | – | 202 422 429 | Later (needs `features.otp`) | CG-001 |
| `resendActivationCode` | POST | `/auth/activation/resend` | legacy | – | – | 202 422 429 | Later (needs `features.otp`) | CG-001 |
| `getActivationChallengeStatus` | POST | `/auth/activation/status` | legacy | – | – | 200 422 429 | API call only, not polled: its answer never changes between sends (FD-43) | – |
| `verifyActivationCode` | POST | `/auth/activation/verify` | legacy | – | – | 200 422 429 | Later (needs `features.otp`) | CG-001 |
| `completeActivation` | POST | `/auth/activation/complete` | legacy | – | – | 200 422 429 | Later (needs `features.otp`) | CG-001 |
| `getMe` | GET | `/me` | legacy | – | – | 200 401 | Phase 2 | Standard envelope, though not marked `x-contract: standard` (architecture §2.2) |
| `startContactChange` | POST | `/me/contact_changes` | legacy | – | – | 202 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `resendContactChangeCode` | POST | `/me/contact_changes/resend` | legacy | – | – | 202 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `getContactChangeChallengeStatus` | POST | `/me/contact_changes/status` | legacy | – | – | 200 401 422 429 | API call ready; no screen yet (Later, needs `features.otp`; FD-43) | – |
| `confirmContactChange` | POST | `/me/contact_changes/confirm` | legacy | – | – | 200 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `startContactVerification` | POST | `/me/contact_verifications` | legacy | – | – | 202 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `resendContactVerificationCode` | POST | `/me/contact_verifications/resend` | legacy | – | – | 202 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `getContactVerificationChallengeStatus` | POST | `/me/contact_verifications/status` | legacy | – | – | 200 401 422 429 | API call ready; no screen yet (Later, needs `features.otp`; FD-43) | – |
| `confirmContactVerification` | POST | `/me/contact_verifications/confirm` | legacy | – | – | 200 401 422 429 | Later (needs `features.otp`) | CG-001 |
| `createApiTokens` | POST | `/auth/tokens` | legacy | – | – | 201 401 429 | Native (blocked, FD-13/14) | CG-001 |
| `refreshApiTokens` | POST | `/auth/tokens/refresh` | legacy | – | – | 200 401 429 | Native (blocked, FD-13/14) | CG-001 |
| `revokeCurrentApiSession` | DELETE | `/auth/tokens/current` | legacy | – | – | 200 401 | Native (blocked, FD-13/14) | CG-001 |
| `listApiSessions` | GET | `/auth/sessions` | legacy | – | – | 200 401 | Native (blocked, FD-13/14) | CG-001 |
| `revokeAllApiSessions` | DELETE | `/auth/sessions` | legacy | – | – | 200 401 | Native (blocked, FD-13/14) | CG-001 |
| `revokeApiSession` | DELETE | `/auth/sessions/{id}` | legacy | – | – | 200 401 404 | Native (blocked, FD-13/14) | CG-001 |

## Organization

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listBranches` | GET | `/branches` | standard | yes | manage_branches | 200 400 401 403 | **Phase 3** | – |
| `createBranch` | POST | `/branches` | standard | – | manage_branches | 201 401 403 404 422 | **Phase 3** | CG-007 (documents an unreachable 404); BB-001 (no audit entry) |
| `getBranch` | GET | `/branches/{id}` | standard | – | manage_branches | 200 401 403 404 | **Phase 3** | – |
| `updateBranch` | PATCH | `/branches/{id}` | standard | – | manage_branches | 200 401 403 404 422 | **Phase 3** | CG-006 (cannot send null); BB-001 (no audit entry); BB-002 |
| `updateBranchViaPut` | PUT | `/branches/{id}` | standard | – | – | 200 401 403 404 422 | Not used | Same as `updateBranch`; 3asb uses PATCH only |
| `deleteBranch` | DELETE | `/branches/{id}` | standard | – | manage_branches | 200 401 403 404 422 | **Phase 3** | CG-001; CG-005 (reason, refusal reasons) |
| `deactivateBranch` | PATCH | `/branches/{id}/deactivate` | standard | – | manage_branches | 200 401 403 404 409 422 | **Phase 3** | CG-005 |
| `reactivateBranch` | PATCH | `/branches/{id}/reactivate` | standard | – | manage_branches | 200 401 403 404 409 | **Phase 3** | CG-005 (undocumented 422); BB-002 |
| `listDepartments` | GET | `/departments` | standard | yes | manage_evaluation_templates, manage_settings | 200 400 401 403 | **Phase 3** | CG-007 (sorts in prose only) |
| `createDepartment` | POST | `/departments` | standard | – | – | 201 401 403 422 | **Phase 3** | CG-003 (permission not named) |
| `getDepartment` | GET | `/departments/{id}` | standard | – | – | 200 401 403 404 | **Phase 3** | CG-003 (permission not named) |
| `updateDepartment` | PATCH | `/departments/{id}` | standard | – | – | 200 401 403 404 422 | **Phase 3** | CG-003 (permission not named) |
| `updateDepartmentViaPut` | PUT | `/departments/{id}` | standard | – | – | 200 401 403 404 422 | Not used | 3asb uses PATCH only |
| `deleteDepartment` | DELETE | `/departments/{id}` | standard | – | – | 200 401 403 404 422 | **Phase 3** | CG-001; CG-004 (unassigns employees) |
| `listJobTitles` | GET | `/job_titles` | standard | yes | manage_employees, manage_settings | 200 400 401 403 | **Phase 3** | CG-007 (sorts in prose only) |
| `createJobTitle` | POST | `/job_titles` | standard | – | – | 201 401 403 422 | **Phase 3** | CG-003 (permission not named) |
| `updateJobTitle` | PATCH | `/job_titles/{id}` | standard | – | – | 200 401 403 404 422 | **Phase 3** | CG-003 (permission not named) |
| `updateJobTitleViaPut` | PUT | `/job_titles/{id}` | standard | – | – | 200 401 403 404 422 | Not used | 3asb uses PATCH only |
| `listHolidays` | GET | `/holidays` | standard | – | manage_holidays | 200 400 401 403 | **Phase 3** | CG-007 (`meta.year` untyped) |
| `createHoliday` | POST | `/holidays` | standard | – | – | 201 401 403 422 | **Phase 3** | CG-003 (permission not named) |
| `updateHoliday` | PATCH | `/holidays/{id}` | standard | – | – | 200 401 403 404 422 500 | **Phase 3** | CG-003 (permission not named) |
| `updateHolidayViaPut` | PUT | `/holidays/{id}` | standard | – | – | 200 401 403 404 422 500 | Not used | 3asb uses PATCH only |
| `deleteHoliday` | DELETE | `/holidays/{id}` | standard | – | – | 200 401 403 404 500 | **Phase 3** | CG-001 |

## Employees

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listEmployees` | GET | `/employees` | standard | yes | view_employees | 200 400 401 403 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createEmployee` | POST | `/employees` | standard | – | manage_employees | 201 401 403 422 | Phase 4 | – |
| `getEmployee` | GET | `/employees/{id}` | standard | – | view_employees | 200 401 403 404 | Phase 4 | – |
| `updateEmployee` | PATCH | `/employees/{id}` | standard | – | – | 200 401 403 404 422 | Phase 4 | – |
| `updateEmployeeViaPut` | PUT | `/employees/{id}` | standard | – | – | 200 401 403 404 422 | Phase 4 | – |
| `activateEmployee` | PATCH | `/employees/{id}/activate` | standard | – | – | 200 401 403 404 409 | Phase 4 | – |
| `deactivateEmployee` | PATCH | `/employees/{id}/deactivate` | standard | – | – | 200 401 403 404 409 | Phase 4 | – |

## Attendance

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `checkIn` | POST | `/attendance/check_in` | legacy | – | – | 201 401 403 404 422 | Phase 4 | – |
| `checkOut` | POST | `/attendance/check_out` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `getTodayAttendance` | GET | `/attendance/today` | legacy | – | – | 200 401 | Phase 4 | – |
| `listAttendanceRecords` | GET | `/attendance_records` | legacy | – | – | 200 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createAttendanceRecord` | POST | `/attendance_records` | standard | – | manage_attendance | 201 401 403 404 422 | Phase 4 | – |
| `createAttendanceRecordsBulk` | POST | `/attendance_records/bulk` | standard | – | manage_attendance | 201 400 401 403 422 | Phase 4 | CG-001 |
| `getAttendanceRecord` | GET | `/attendance_records/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `updateAttendanceRecord` | PATCH | `/attendance_records/{id}` | legacy | – | manage_attendance | 200 401 403 404 422 | Phase 4 | – |
| `updateAttendanceRecordViaPut` | PUT | `/attendance_records/{id}` | legacy | – | – | 200 | Phase 4 | – |
| `deleteAttendanceRecord` | DELETE | `/attendance_records/{id}` | standard | – | – | 200 401 403 404 422 | Phase 4 | CG-001 |

## Devices

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `recordDevicePunch` | POST | `/attendance/punch` | legacy | – | – | 200 401 404 422 429 | Not planned (device realm) | – |

## Employee requests

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listEmployeeRequests` | GET | `/employee_requests` | legacy | – | – | 200 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createEmployeeRequest` | POST | `/employee_requests` | legacy | – | – | 201 401 403 422 | Phase 4 | – |
| `getEmployeeRequest` | GET | `/employee_requests/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `approveEmployeeRequest` | PATCH | `/employee_requests/{id}/approve` | legacy | – | approve_requests | 200 401 403 404 422 | Phase 4 | – |
| `rejectEmployeeRequest` | PATCH | `/employee_requests/{id}/reject` | legacy | – | approve_requests | 200 401 403 404 422 | Phase 4 | – |
| `cancelEmployeeRequest` | PATCH | `/employee_requests/{id}/cancel` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |

## Requests

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `getRequestAttendanceForDate` | GET | `/employee_requests/attendance_for_date` | standard | – | – | 200 400 401 403 404 | Phase 4 | CG-001 |
| `bulkPayEmployeeRequests` | POST | `/employee_requests/bulk_pay` | standard | – | pay_advances | 200 400 401 403 | Phase 4 | CG-001 |
| `payEmployeeRequest` | PATCH | `/employee_requests/{id}/pay` | standard | – | pay_advances | 200 401 403 404 422 | Phase 4 | CG-001 |

## Payroll

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listAdjustments` | GET | `/adjustments` | standard | yes | – | 200 400 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createAdjustment` | POST | `/adjustments` | standard | – | manage_adjustments | 201 401 403 422 | Phase 4 | – |
| `createAdjustmentsBulk` | POST | `/adjustments/bulk` | standard | – | – | 201 400 401 403 422 | Phase 4 | CG-001 |
| `bulkApproveAdjustments` | POST | `/adjustments/bulk_approve` | standard | – | approve_adjustments | 200 400 401 403 | Phase 4 | CG-001 |
| `bulkRejectAdjustments` | POST | `/adjustments/bulk_reject` | standard | – | approve_adjustments | 200 400 401 403 | Phase 4 | CG-001 |
| `getAdjustment` | GET | `/adjustments/{id}` | standard | – | – | 200 401 403 404 | Phase 4 | – |
| `updateAdjustment` | PATCH | `/adjustments/{id}` | standard | – | edit_approved_adjustments | 200 401 403 404 422 | Phase 4 | – |
| `updateAdjustmentViaPut` | PUT | `/adjustments/{id}` | standard | – | – | 200 401 403 404 422 | Phase 4 | – |
| `deleteAdjustment` | DELETE | `/adjustments/{id}` | standard | – | – | 200 401 403 404 | Phase 4 | CG-001 |
| `approveAdjustment` | PATCH | `/adjustments/{id}/approve` | standard | – | approve_adjustments | 200 401 403 404 409 422 | Phase 4 | – |
| `rejectAdjustment` | PATCH | `/adjustments/{id}/reject` | standard | – | approve_adjustments | 200 401 403 404 409 422 | Phase 4 | – |
| `listPayrollPeriods` | GET | `/payroll_periods` | legacy | – | – | 200 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createPayrollPeriod` | POST | `/payroll_periods` | legacy | – | create_payroll | 201 401 403 422 | Phase 4 | – |
| `getPayrollPeriod` | GET | `/payroll_periods/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `deletePayrollPeriod` | DELETE | `/payroll_periods/{id}` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `submitPayrollPeriodForReview` | PATCH | `/payroll_periods/{id}/submit_for_review` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `approveAllPendingInPayrollPeriod` | PATCH | `/payroll_periods/{id}/approve_all_pending` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `finalizePayrollPeriod` | PATCH | `/payroll_periods/{id}/finalize` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `markPayrollPeriodPaid` | PATCH | `/payroll_periods/{id}/mark_paid` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `regeneratePayrollPeriod` | PATCH | `/payroll_periods/{id}/regenerate` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `reopenPayrollPeriod` | PATCH | `/payroll_periods/{id}/reopen` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `completePayrollBranchReview` | PATCH | `/payroll_periods/{id}/complete_branch_review` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `listPayrollEntries` | GET | `/payroll_periods/{payroll_period_id}/payroll_entries` | legacy | – | – | 200 401 | Phase 4 | – |
| `getPayrollEntry` | GET | `/payroll_periods/{payroll_period_id}/payroll_entries/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `updatePayrollEntry` | PATCH | `/payroll_periods/{payroll_period_id}/payroll_entries/{id}` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `updatePayrollEntryViaPut` | PUT | `/payroll_periods/{payroll_period_id}/payroll_entries/{id}` | legacy | – | – | 200 | Phase 4 | – |
| `listPayrollPeriodAdjustments` | GET | `/payroll_periods/{payroll_period_id}/payroll_adjustments` | legacy | – | – | 200 401 404 | Phase 4 | – |
| `createPayrollPeriodAdjustment` | POST | `/payroll_periods/{payroll_period_id}/payroll_adjustments` | legacy | – | manage_adjustments | 201 401 403 404 422 | Phase 4 | – |
| `deletePayrollPeriodAdjustment` | DELETE | `/payroll_periods/{payroll_period_id}/payroll_adjustments/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `approvePayrollLineItem` | PATCH | `/payroll_line_items/{id}/approve` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `rejectPayrollLineItem` | PATCH | `/payroll_line_items/{id}/reject` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |

## Advances

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listAdvances` | GET | `/advances` | standard | yes | – | 200 400 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `getAdvance` | GET | `/advances/{id}` | standard | – | – | 200 401 403 404 | Phase 4 | CG-001 |

## Shifts

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listShifts` | GET | `/shifts` | legacy | – | – | 200 401 | Phase 4 | Phase 2 navigation names it; not called yet |
| `createShift` | POST | `/shifts` | legacy | – | manage_shifts | 201 401 403 422 | Phase 4 | – |
| `getShift` | GET | `/shifts/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `updateShift` | PATCH | `/shifts/{id}` | legacy | – | manage_shifts | 200 401 403 404 422 | Phase 4 | – |
| `updateShiftViaPut` | PUT | `/shifts/{id}` | legacy | – | – | 200 | Phase 4 | – |
| `deleteShift` | DELETE | `/shifts/{id}` | legacy | – | manage_shifts | 200 401 403 404 422 | Phase 4 | – |
| `listPenaltyRules` | GET | `/shifts/{shift_id}/penalty_rules` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `createPenaltyRule` | POST | `/shifts/{shift_id}/penalty_rules` | legacy | – | – | 201 401 403 404 422 | Phase 4 | – |
| `updatePenaltyRule` | PATCH | `/shifts/{shift_id}/penalty_rules/{id}` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `updatePenaltyRuleViaPut` | PUT | `/shifts/{shift_id}/penalty_rules/{id}` | legacy | – | – | 200 | Phase 4 | – |
| `deletePenaltyRule` | DELETE | `/shifts/{shift_id}/penalty_rules/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `listShiftAssignments` | GET | `/shift_assignments` | legacy | – | – | 200 401 | Phase 4 | – |
| `createShiftAssignment` | POST | `/shift_assignments` | legacy | – | – | 201 401 403 422 | Phase 4 | – |
| `getShiftAssignment` | GET | `/shift_assignments/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `updateShiftAssignment` | PATCH | `/shift_assignments/{id}` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `updateShiftAssignmentViaPut` | PUT | `/shift_assignments/{id}` | legacy | – | – | 200 | Phase 4 | – |
| `deleteShiftAssignment` | DELETE | `/shift_assignments/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |

## Salary

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `listSalaryProfiles` | GET | `/users/{user_id}/salary_profiles` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `createSalaryProfile` | POST | `/users/{user_id}/salary_profiles` | legacy | – | manage_salary_profiles | 201 401 403 404 422 | Phase 4 | – |
| `getSalaryProfile` | GET | `/users/{user_id}/salary_profiles/{id}` | legacy | – | – | 200 401 403 404 | Phase 4 | – |
| `updateSalaryProfile` | PATCH | `/users/{user_id}/salary_profiles/{id}` | legacy | – | – | 200 401 403 404 422 | Phase 4 | – |
| `updateSalaryProfileViaPut` | PUT | `/users/{user_id}/salary_profiles/{id}` | legacy | – | – | 200 | Phase 4 | – |

## Reports

| operationId | Method | Path | Contract | Paged | Permission in summary | Documented statuses | 3asb | Notes |
|---|---|---|---|---|---|---|---|---|
| `getPayrollSummaryReport` | GET | `/reports/payroll/summary` | legacy | – | view_payroll_analytics | 200 401 404 | Phase 4 | – |
| `exportPayrollReport` | GET | `/reports/payroll/export` | legacy | – | view_payroll_analytics | 200 401 404 | Phase 4 | – |
| `getAttendanceReport` | GET | `/reports/attendance` | legacy | – | view_attendance | 200 401 403 404 422 | Phase 4 | – |
