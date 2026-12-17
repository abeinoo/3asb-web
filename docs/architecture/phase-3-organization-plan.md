# Phase 3 plan: Organization (branches, departments, job titles, holidays)

| | |
|---|---|
| **Status** | **Proposed, awaiting owner approval.** Discovery only: nothing in this plan is implemented. |
| **Date** | 2026-12-16 |
| **Builds on** | Phase 1 (`packages/*`) and Phase 2 (`apps/web` shell), both approved; architecture §5, §6, §10 |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759` (the pinned client in `packages/api`) |
| **Related** | [`api-capability-matrix.md`](api-capability-matrix.md), [`../backend-bugs/README.md`](../backend-bugs/README.md) |

Identity values (colours, type, motion, logo) remain **draft**. Arabic copy written for this phase will be draft and
needs native review.

---

## 1. Scope

**In scope:** the four Organization resources the API offers, end to end in Arabic (RTL) and English (LTR):

| Resource | List | Read one | Create | Edit | Lifecycle | Delete |
|---|---|---|---|---|---|---|
| Branches | `listBranches` | `getBranch` | `createBranch` | `updateBranch` | `deactivateBranch`, `reactivateBranch` (reason) | `deleteBranch` (reason; never-used only) |
| Departments | `listDepartments` | (row data) | `createDepartment` | `updateDepartment` (name) | `updateDepartment` (`active`) | `deleteDepartment` (see CG-004) |
| Job titles | `listJobTitles` | (row data; there is no `get`) | `createJobTitle` | `updateJobTitle` (name) | `updateJobTitle` (`active`) | none in the API, by design |
| Holidays | `listHolidays` (by year) | (row data; there is no `get`) | `createHoliday` | `updateHoliday` | none | `deleteHoliday` |

That is 19 of the 23 Organization operations. The four `…ViaPut` operations duplicate the PATCH ones and are not
used.

**Out of scope:**
- workforce screens (employees, attendance, shifts, requests, payroll), which are Phase 4;
- POS terminals and a location's warehouse association, which the API does not offer
  (`BranchesController`: "managed on the web screens"). See open decision D4 for a link-out;
- maps and geocoding;
- the Rails-only screens, which stay link-outs (FD-19);
- React Native;
- any backend change.

## 2. How this plan was made

- **Contract:** every Organization operation, schema and shared component in `openapi.yaml` at the pinned
  commit, plus `conventions.md` §3–9 (envelope, errors, validation, pagination, `ListQuery`, authorization).
- **Code reading (read-only):**
  - the four Work Pulse API controllers and their policies;
  - the branch services (`OrganizationAccess::*Branch`), `Scheduling::HolidayCalendar`;
  - the models' validations, and the locale resolution.
  No Work Pulse file was changed; its working tree is clean at the pinned commit.
- **Runtime checks:**
  - Two read-and-write probes ran against my own local Rails on port 3001, using the separate synthetic
    database `work_pulse_3asb_e2e`. Each probe refuses to run unless `/me` names the synthetic business.
  - No migration ran.
  - The Rails server on port 3000 that someone else started was neither used nor stopped. It may point at the
    development database, which appears to hold production-derived data.
  - The probes left one inactive "E2E Lifecycle …" branch and one inactive job title in the synthetic
    database. The rest was cleaned up.
- **Brand:** `brand-identity.md`, `colors.md`, `typography.md`, `motion.md`, `iconography/icons.md` and the
  applications stress test (`identity/applications/`). All of them are drafts.
- **Bundle:** a production build, with bytes attributed to packages from the sourcemap (§11).

## 3. What the API gives, and what it does not

The full per-operation view is in [`api-capability-matrix.md`](api-capability-matrix.md) (Organization section).
The points that shape the screens:

**Confirmed at runtime:**
- **Lists:**
  - All four are standard-contract operations.
  - Branches, departments and job titles return the full list unless `page` or `per_page` is sent. Sending
    either returns `meta.pagination` (`page`, `per_page`, `total`, `total_pages`, `next_page`,
    `previous_page`).
  - Holidays are by calendar year, unpaged.
- **Filters and sorts:**
  - Branches: `filter[active]`, `filter[branch_type]`; sorts `name` and `created_at`; `-` reverses.
  - Departments and job titles: `filter[active]`; sort `name` only (CG-007).
  - `q` searches the name.
  - An unknown sort or filter returns `400` with `details[0].field` and code `unknown_sort` or
    `unknown_filter`.
- **Validation:** `422 validation_failed` with `details[] = { field, code, message }`. Codes seen: `blank`,
  `taken` (case-insensitive name uniqueness), `inclusion`. The messages are localized (see CG-008).
- **Branch lifecycle:**
  - A missing reason returns `422 validation_failed` with empty `details`.
  - Already active or inactive returns `409 conflict`.
  - "Has history" returns `422 business_rule_violation`, and only its message says why (CG-005).
  - Deactivation and reactivation are audited. Create and update are not, although the contract says
    otherwise (BB-001).
- **Department delete:** unassigns its employees and succeeds (CG-004).
- **Deletes:** return `data: { id, deleted: true }`, which the contract leaves untyped (CG-001). 3asb uses only
  the status.
- **Permissions:** the synthetic `manage_branches`-only account gets `403` on `listDepartments` and
  `listHolidays`.

**Not offered by the API:**
- usage counts ("how many employees in this department", "does this branch have history");
- optimistic locking: there is no `lock_version`, ETag or `If-Match`, so concurrent edits are last-write-wins;
- audit history views;
- a way to choose the language of server messages (CG-008).

3asb will not imitate any of these in the frontend.

## 4. Data access (TanStack Query, architecture §5.3)

| Concern | Rule for Phase 3 |
|---|---|
| Query keys | `[operationId, params]`: `["listBranches", { q, active, type, sort, page }]`, `["getBranch", { id }]`, `["listDepartments", …]`, `["listJobTitles", …]`, `["listHolidays", { year }]` |
| Paging | Always send `page` and `per_page=25` for branches, departments and job titles, so every list is server-paged (`meta.pagination`) and never grows unbounded. `placeholderData: keepPreviousData` keeps the old page visible while the next loads |
| Freshness | Reference data: `staleTime` 5 minutes, refetch on window focus (architecture §5.3) |
| Reads | Retry at most twice, on network errors and 5xx only (Phase 2 rule) |
| Writes | No retry, no optimistic update. The submit control ignores repeat presses while a write is pending (the Phase 2 pattern, without `isPending`; see the Phase 2 notes) |
| After a write | Invalidate the resource's list keys and its `get` key. After any branch create, lifecycle change or delete, also invalidate `["getMe"]`, because `/me` carries reachable branches (`authentication.md`) |
| Untyped data | Delete responses: status only (CG-001). Holidays: the year shown is the year requested, not `meta.year` (CG-007) |
| Clearing a field | Branch `address` and `phone_number` are cleared by sending `""`, the only value the generated type allows (CG-006). `null` and `""` both display as "Not set" |
| Sort and filter values | Only values the contract documents (CG-007): branches `name`, `-name`, `created_at`, `-created_at`; departments and job titles `name`, `-name`. Branch type values come from the `Branch.branch_type` enum in the generated types |

### Error handling per response

| Response | Where | What the user sees |
|---|---|---|
| `400 bad_request` on a list | A hand-edited URL slipped past validation | The error state with "Reset filters". URL search params are validated first (§6), so this should be rare |
| `401` | Anywhere | Phase 2 global flow: back to sign-in, then return |
| `403 forbidden` | List or write | "You don't have access to …", with the request ID. `/me` is refetched, so navigation catches up with a changed role |
| `404 not_found` | Detail, or a write on a vanished row | "This branch no longer exists or is outside your access" (architecture §5.3), with a link back to the list. The list is invalidated |
| `409 conflict` | Branch lifecycle | "This branch was changed by someone else. The page has been updated." The detail is refetched, and the dialog closes |
| `422 validation_failed` with `details` | Forms | Field errors for `details[].field` values that are on the form, translated by `details[].code` from the 3asb catalog (`blank`, `taken`, `inclusion`, `too_long`, numeric codes). An unknown code shows the server message (see `lang` below). Details for fields not on the form go to a form-level error summary |
| `422 validation_failed` without `details` | Branch reason (CG-005) | The server message in the dialog's error area, not attached to the field |
| `422 business_rule_violation` | Branch deactivate and delete, department delete | The server message (it is the only explanation). On branch delete, also the documented next step, "Deactivate instead" |
| `500 internal_error` | Documented on holiday update and delete ("fails closed") | "Nothing was saved. Try again." with the request ID. The user can retry by hand; there is no automatic retry |
| `429` | Anywhere | Phase 2 behaviour, using `Retry-After` |

**Server messages** (`business_rule_violation`, lifecycle `conflict`, unknown validation codes) are shown in a
`ServerMessage` element with `lang` and `dir` set from `/me` `session.locale`, the language Rails used (CG-008).
An Arabic sentence inside the English UI is therefore marked as Arabic for screen readers and keeps its
direction. 3asb does not translate or rewrite backend messages.

## 5. Permissions and visibility (UI hints only)

| Resource | Shown when `/me` `access.permissions` has | Source |
|---|---|---|
| Branches | `manage_branches` | `listBranches` summary |
| Departments | `manage_evaluation_templates` or `manage_settings` | `listDepartments` summary |
| Job titles | `manage_employees` or `manage_settings` | `listJobTitles` summary |
| Holidays | `manage_holidays` | `listHolidays` summary |

- The Phase 2 navigation already uses exactly these rules (`apps/web/src/navigation/sections.ts`).
- The write operations name no permission (CG-003, extended). Phase 3 therefore shows create, edit and
  lifecycle actions to whoever can see the list. Rails decides, and a `403` on a write shows the "not allowed"
  message.
- 3asb does not copy policy rules from Rails source.
- A direct URL to a section the user cannot see renders the shell with a "not allowed" state: the API's 403,
  not a frontend guess. It neither redirects nor reveals anything.

## 6. Screens and URLs

Routes live under the existing `_app` layout, so they get the shell, sign-in protection and focus handling.
The Phase 2 placeholder `$section` route stays for the Phase 4 sections. These four sections get their own
routes.

| URL (under `/app`) | Screen | Search params (validated; unknown values fall back to defaults) |
|---|---|---|
| `/branches` | Branch list | `q` (≤ 100 chars), `status` = `active` (default) \| `inactive` \| `all`, `type` = a `branch_type` value, `sort` = `name` (default) \| `-name` \| `created_at` \| `-created_at`, `page` ≥ 1 |
| `/branches/new` | Create branch | none |
| `/branches/$branchId` | Branch detail | none |
| `/branches/$branchId/edit` | Edit branch | none |
| `/departments` | Department list (create, rename and delete in dialogs) | `q`, `status`, `sort` = `name` \| `-name`, `page` |
| `/job-titles` | Job title list (create and rename in dialogs) | `q`, `status`, `sort`, `page` |
| `/holidays` | Holidays for one year (add, edit and delete in dialogs) | `year` (1900–9999). If missing, it defaults to the year of `/me` `business.business_date`; assumption A1 |

Filters, sort, search and page live in the URL (FD-06), so a filtered list survives reload, back/forward and
sharing a link. Changing a filter resets `page` to 1. Search updates the URL as the user types, debounced, using
`replace` so history is not flooded.

### 6.1 Branch list

- **Header:** the `h1` "Branches", and the primary action "Add branch". There is one primary action per page,
  and it is the page's only Saffron element, following the stress test's "Saffron marks what needs you".
- **Toolbar:** search, status filter, type filter, sort. All are native `<select>` elements and a search
  field (§8.2).
- **Results:**
  - from 48rem, a table with Name (a link to detail), Type, Address, Geolocation (On/Off as words), Status;
  - below 48rem, the same rows as receipt-style list items with dotted separators, following the stress test.
- **Status:** "Inactive" is marked with a neutral chip that carries the word. "Active" is the default and is
  not decorated. No colour-only status (`colors.md`: never colour alone).
- **Footer:** pagination, "Page 2 of 5 · 112 branches".
- **States:**
  - loading: skeleton rows inside `role="status"`;
  - empty with no filters: "No branches yet", plus the create action;
  - empty with filters: "No branches match", plus "Clear filters";
  - error: the Phase 2 `ErrorState`, with the request ID and retry for retryable errors.

### 6.2 Branch detail

- **Header:** the `h1` with the branch name, and an "Inactive" chip when inactive.
- **Summary card (receipt style, as on Home):** type, address, phone (LTR), geolocation (on/off; latitude,
  longitude and radius in IBM Plex figures, LTR), created and updated dates.
- **Actions:**
  - Edit;
  - Deactivate or Reactivate, whichever matches the current state;
  - Delete, a quiet destructive action at the bottom with an explanation.
- **Deactivate dialog:**
  - A required "Reason" textarea, required because the contract summary says so (CG-005).
  - Errors: the server message for `business_rule_violation` (last active branch, staff still assigned);
    `409`, which refreshes the page.
- **Reactivate dialog:** an optional reason, because the contract summary does not require one.
- **Delete dialog:**
  - Explains, from the contract: "Only a branch that has never been used can be deleted. A branch with
    history must be deactivated instead."
  - A required reason.
  - On `422 business_rule_violation`, shows the server message and offers "Deactivate instead".
  - On success, goes to the list and announces "Branch deleted".
- **Optional link-out:** a "Manage POS terminals and warehouse in Work Pulse" link to the Rails branch screen
  (D4).

### 6.3 Branch form (create and edit)

- **Name:** required marker. Rails decides; the marker reflects the documented `blank` validation, seen at
  runtime.
- **Type:** a native select with the six enum values.
  - On create, no type is preselected, so the user chooses. 3asb does not rely on the undocumented `sales`
    default (CG-006).
  - The labels are translated. `laundry` and `warehouse` are just type names here; those modules stay in Rails.
- **Address:** optional.
- **Phone:** `type="tel"`, `dir="ltr"`, optional.
- **Geolocation:**
  - A checkbox.
  - When it is on, latitude, longitude and radius are shown: `dir="ltr"` text inputs with
    `inputmode="decimal"`. The values are kept as decimal strings and never parsed to numbers (architecture
    §5.4).
  - Rails validates presence and ranges. The runtime check showed `blank` on latitude and longitude when
    geolocation was enabled without them.
  - Showing or hiding these fields is presentation only. 3asb does not validate ranges.
- **Submit:** "Save". Pending state, with no double submit. On success, go to the detail page and announce
  "Branch saved" (`role="status"`).
- **Cancel:** back to where the user came from.
- **Errors:** field errors under each input, and an error summary at the top that links to each field
  (WCAG 3.3.1), focused after a failed submit.

### 6.4 Departments

- **List:** name and status. Per row: Rename, Deactivate or Activate (`updateDepartment` `{ active }`), Delete.
- **Create and rename:** one name field in a dialog. `taken` maps to "A department with this name already
  exists".
- **Delete dialog (CG-004):**
  - States plainly: "Employees in this department will no longer have a department. To keep their
    assignment, deactivate the department instead." It offers both buttons.
  - Optionally shows the employee count (D1).
  - On `422 business_rule_violation` (evaluation templates or reviews exist), shows the server message.
- **No detail page:** `getDepartment` returns nothing beyond the list row.

### 6.5 Job titles

- **List:** name and status. Per row: Rename, Deactivate or Activate.
- **Rename dialog:** carries the contract's note, "Employees keep the job title they were saved with."
- **No delete:** the API has none, by design. The screen says nothing about deletion.

### 6.6 Holidays

- **Header:** the `h1` "Holidays 2026", with previous-year and next-year links (`?year=`) and the primary
  action "Add holiday".
- **List:** grouped by month. Each row has the date (in the business calendar format: Gregorian, Latin
  digits, provisional per FD-17), the name, and the kind ("Public" or "Company" as words).
- **Add and edit dialog:** date (D5), name (the server enforces 120 characters; 3asb shows the server's
  `too_long` rather than adding its own limit), kind (a native radio group).
  - `taken` on `date` maps to "There is already a holiday on this date".
- **Delete:** a confirmation dialog. A `500` here means "nothing was deleted" (contract: fails closed).

### 6.7 Shared behaviour

- **Focus:**
  - Opening a dialog focuses its first field, or its heading for confirmations.
  - Closing a dialog returns focus to the button that opened it.
  - After a delete, focus goes to the list heading, because the trigger no longer exists.
- **Announcements:** every save, delete and lifecycle change is announced with `role="status"`. The stamp
  animation is **not** used: `motion.md` reserves it for punch-ins, handovers, closed days and approvals.
- **Document title:** "Branches · 3asb", "E2E Main Branch · Branches · 3asb", and so on (the Phase 2
  `useDocumentTitle`).
- **Dates and times:**
  - `created_at` and `updated_at` are shown in the business timezone (architecture §5.4).
  - Holiday dates are business dates (`YYYY-MM-DD`), formatted with no time-zone conversion
    (`formatBusinessDate`).

## 7. RTL, LTR and language

- **Logical CSS only.** The Phase 2 tooling test already fails on physical properties and colour literals.
- **LTR islands:** phone, coordinates, radius and IDs are always `dir="ltr"`, in IBM Plex Sans Arabic with
  tabular figures (`typography.md`: figures).
- **Mixed-language text:** names of people and records are user content and are wrapped in `<bdi>`.
- **Digits:** Latin and Gregorian, as provisionally set in `apps/web/src/config/format.ts` until FD-17 is
  decided.
- **Copy:**
  - A new catalog, `packages/i18n/catalogs/{en,ar}/organization.json`.
  - It covers the enum labels (6 branch types, 2 holiday kinds, status) and the validation-code messages,
    which go in `common.json`.
  - The compile-time parity checks and the Phase 2 catalog tests are extended to it.
  - A `satisfies Record<Branch["branch_type"], …>` check makes a new enum value in the contract fail the
    typecheck until it has a label.
  - The Arabic copy is a draft, marked `needs-native-review`.

## 8. Components and structure

### 8.1 Where code goes

```
packages/core/src/lists.ts          (new, framework-free) list query building: page/per_page/q/sort/filter
                                     → typed openapi-fetch query; sort allowlists quoted from the contract
packages/i18n/catalogs/*/organization.json   (new) organization copy, en + ar
apps/web/src/features/organization/
  branches/   api.ts (queryOptions, mutations) · search.ts (URL validation) · BranchListScreen.tsx
              BranchDetailScreen.tsx · BranchFormScreen.tsx · BranchLifecycleDialogs.tsx · *.test.tsx
  departments/ api.ts · search.ts · DepartmentListScreen.tsx · DepartmentDialogs.tsx · *.test.tsx
  job-titles/  api.ts · search.ts · JobTitleListScreen.tsx · JobTitleDialogs.tsx · *.test.tsx
  holidays/    api.ts · search.ts · HolidayYearScreen.tsx · HolidayDialogs.tsx · *.test.tsx
apps/web/src/components/            (new shared components below)
apps/web/src/router.tsx             lazy routes per section (§11, B1)
```

`packages/core` stays free of React (FD-23). The list helper is plain TypeScript, so the mobile app can reuse it
later.

### 8.2 New shared components

| Component | Built on | Notes |
|---|---|---|
| `ListPage` | HTML | Heading, primary action slot, toolbar, results, pagination; one layout for all four lists |
| `SearchField` | React Aria `SearchField` | Label, clear button, `maxLength` 100, debounced URL update |
| `SelectField` | native `<select>` | Filters, sort, branch type. Native rather than React Aria `Select`: accessible, RTL-correct, good on mobile, no bundle cost |
| `DataTable` | semantic `<table>` | Caption, `scope="col"`, `aria-sort` on the sorted column. Below 48rem the screen renders `ReceiptList` instead. Only one of the two is in the DOM (a `matchMedia` hook), so screen readers never meet two copies |
| `ReceiptList` | `<ul>` | The stress test's receipt rows; each row's primary action is a real link |
| `Pagination` | `<nav aria-label>` with links | Real links (they open in a new tab, and work without JS state); "Page x of y · n items" |
| `StatusChip` | HTML | Word first, neutral tint. Not a colour-only signal |
| `Dialog`, `ConfirmDialog`, `FormDialog` | React Aria `Modal` and `Dialog` (already used for the menu sheet) | Focus trap, Escape, focus return, `aria-labelledby` the heading |
| `TextAreaField` | React Aria `TextField` with `TextArea` | The reason fields |
| `CheckboxField`, `RadioGroupField` | native inputs in `fieldset` and `legend` | Geolocation toggle, holiday kind |
| `DateField` | React Aria `DateField` (D5) | Holiday date; locale-aware segments, RTL-correct; loaded only in the holidays chunk |
| `ErrorSummary` | HTML | Linked list of field errors, focused after a failed submit |
| `ServerMessage` | HTML | Backend text with `lang` and `dir` from `/me` `session.locale` (CG-008) |
| `useApiForm` | hook | Maps `ApiError.details` to fields by `field` and `code`, keeps unmapped errors for the summary, and guards against double submit |

The existing `Button`, `TextField`, `States` (`LoadingState`, `EmptyState`, `ErrorState`, `Notice`), `Icon`,
`useT`, `useDescribeError` and `useDocumentTitle` are reused. No React Aria `Menu`, `Select`, `Table` or
`ComboBox` is used: row actions are plain buttons and links. That keeps the bundle down and avoids grid
keyboard models that a simple list does not need.

**Brand use:**
- Colours by role from `colors.md`; no new colours.
- Readex Pro for text; IBM Plex Sans Arabic for figures.
- Icons: `icon-branch` (branches) and `icon-attention` (errors) from the approved sheet. Departments, job
  titles and holidays have no brand icon, so they stay text-only, as Phase 2 navigation does. No new icons
  are invented.
- Table density and stripe spacing are added to the provisional `layout.css`, labelled as not brand tokens
  (D7).

## 9. Accessibility (WCAG 2.2 AA) and responsive

- Tables:
  - a visible caption, or `aria-labelledby` pointing to the page heading;
  - column headers with `scope`;
  - the sorted column carries `aria-sort`. Sorting is changed from the toolbar select, so there is one control
    per action.
- Every input has a visible label. Required fields are marked in text, not only with an asterisk. Errors use
  `aria-describedby`, and the summary is focused after a failed submit (3.3.1, 3.3.3).
- Dialogs trap focus, close with Escape and return focus to their trigger. Destructive dialogs name the
  record, for example "Delete E2E Main Branch?" (2.4.6).
- Targets are at least 24×24 CSS px (2.5.8), and the control height is 2.75rem (the provisional
  `layout.css` value).
- Status is never shown by colour alone (1.4.1; `colors.md`), and contrast follows the draft palette's
  audited pairs.
- Reflow: no horizontal scrolling at 320px (1.4.10). Below 48rem the table becomes a list, and the toolbar
  wraps.
- Live regions:
  - `role="status"` for saves, deletes and the result count after filtering;
  - `role="alert"` only for errors that block the user's task.
- Reduced motion: dialogs appear without movement.

## 10. Testing and acceptance criteria

### 10.1 Tests

| Level | Tool | What |
|---|---|---|
| Unit | Vitest (node) | `lists.ts` query building; URL search validation per screen (bad page → 1, unknown sort → default, `q` capped at 100, unknown `type` dropped, `year` out of range → default); `useApiForm` error mapping (field, code, unmapped, no details); enum-label coverage; catalog parity and draft markers for `organization.json` |
| Component | Vitest + jsdom + MSW (the fake backend extended with the 19 operations, typed against the contract with `satisfies`) | For each screen: loading, empty, empty-with-filters, error with request ID, success. Pagination and filter changes update the URL. Create success navigates and announces. `422` field mapping. `422` without details lands in the dialog. `business_rule_violation` server message carries `lang` from `/me`. `409` refetch. Delete dialog requires a reason. CG-004 warning shown. Focus returns after a dialog. Both `dir` values render. Actions hidden without the permission hint. A `403` on a write is shown. `getMe` is invalidated after branch changes |
| E2E | Playwright against local Rails on `work_pulse_3asb_e2e` (never the development database) | For each resource, in Arabic and English: create → edit → lifecycle → delete where offered, with unique run-stamped names, cleaned up through the API, never depending on how many rows exist. Branches-only account: Branches works, Departments shows "not allowed". Staff: a direct URL to `/branches` shows "not allowed". Filtered deep links survive reload. Keyboard-only branch deactivation. Department delete shows the CG-004 warning, and the employee is unassigned (the documented outcome). Holiday duplicate date shows the `taken` message |
| Accessibility | `@axe-core/playwright` (WCAG 2.0, 2.1 and 2.2 A/AA tags) | Each screen and each open dialog, in both languages, light and dark |
| Responsive | Playwright at 320, 768 and 1280 px × ar/en | No horizontal overflow; table above 48rem, list below. Screenshots saved to `docs/architecture/phase-3-screens/` |
| Review skills (user-invoked) | `/viewport-audit`, `/interface-review` | Suggested after implementation, with screenshots saved into the project, not the Desktop |

E2E database hygiene:
- The synthetic database keeps leftovers from earlier runs, including the probe rows in §2. Tests must not
  assume an empty database.
- A documented reset (drop, `createdb`, the guarded schema load, the guarded seed; no migrations) is added to
  `apps/web/e2e/README.md` for a clean run.

### 10.2 Acceptance criteria (Phase 3 exit)

- [ ] The 19 operations in §1 are reachable from the UI in both languages, and nothing calls an operation or
      reads a field outside the pinned contract.
- [ ] Each list supports search, the documented filters, the documented sorts and server pagination, all in
      the URL.
- [ ] Every documented status of every used operation has a tested UI outcome (§4 table).
- [ ] `npm run verify` passes: typecheck, lint with 0 warnings, all tests, build and **bundle budgets (§11)**.
- [ ] The Playwright Organization suite passes against local Rails (synthetic database) in Arabic and English.
      axe reports no violations; there is no horizontal overflow at 320, 768 and 1280.
- [ ] No physical CSS properties and no colour literals (the existing tooling test). Arabic copy is marked
      for native review.
- [ ] The backend reports (BB-001, BB-002, CG-003–CG-008) are referenced in code where a behaviour depends on
      them (`// Contract gap: CG-005`), and are updated if runtime behaviour differs.
- [ ] Architecture §10, the decision log and this plan are updated with "as built" and the deviations.

## 11. Bundle optimization plan

### 11.1 Today (Phase 2 build, measured 2026-12-16)

| Asset | Raw | gzip | brotli |
|---|---|---|---|
| JS (one chunk) | 515.8 kB | 161.4 kB (Vite) / 159.2 kB (gzip -9) | 137.4 kB |
| CSS | 18.2 kB | 3.7 kB | n/a |
| Fonts (3 TTF: Readex Pro variable, Plex Sans Arabic Regular and SemiBold) | 759.1 kB | 361.3 kB | 296.4 kB |

Vite warns because the single chunk is over 500 kB.

**JS by package** (sourcemap attribution, 489 of 502 KiB attributed):

| Package | KiB | Share |
|---|---|---|
| `react-dom` (production build, verified) | 201.7 | 40.2% |
| `react-aria` + `react-aria-components` | 78.8 | 15.7% |
| `@tanstack/router-core` + `react-router` + `history` + `store` | 71.5 | 14.2% |
| `@tanstack/query-core` | 32.3 | 6.4% |
| FormatJS (`icu-messageformat-parser`, `icu-skeleton-parser`, `intl`, `intl-messageformat`, `react-intl`) | 46.0 | 9.2% |
| `openapi-fetch` | 6.4 | 1.3% |
| 3asb code (`apps/web`, `packages/*`) | about 30 | about 6% |

React Aria's built-in locale strings come to only 1.5 KiB, so they are not worth optimising. The fonts transfer
more than the JavaScript.

### 11.2 Steps

| # | Step | Expected effect | Needs |
|---|---|---|---|
| B1 | **Route-level code splitting.** TanStack Router lazy route components for each Organization screen, and later each Phase 4 domain. The entry keeps React, router, query, intl, the shell and sign-in | Organization code loads only when opened. The entry stays near today's size instead of growing with every phase | Nothing new |
| B2 | **Vendor chunk groups** (`build.rolldownOptions.output.codeSplitting`): React; TanStack; React Aria; FormatJS | No size reduction; vendor chunks stay cached across 3asb deploys, so a release re-downloads only app code | Nothing new |
| B3 | **Precompile ICU messages** at build time and drop the runtime message parser | About 26 KiB raw (parser and skeleton parser), roughly 8–9 kB gzip, from the entry. To be verified with react-intl 12 before committing | Owner approval (D6): `@formatjs/cli`, or the parser declared as a direct dev dependency |
| B4 | **Load only the active locale's catalogs** with a dynamic import per locale | Small today (10.6 kB for all catalogs, raw) but grows with every phase | Nothing new |
| B5 | **Budgets in `npm run verify`.** A dependency-free tooling test reads the build output and fails above the limits. It replaces the generic 500 kB warning | Size regressions fail CI-equivalent checks. Proposed limits: entry JS ≤ 165 kB gzip (today 161.4); each lazy route chunk ≤ 35 kB gzip; CSS ≤ 10 kB gzip; fonts unchanged unless D8 | Nothing new |
| B6 | **`npm run web:size`**: the per-package attribution report used for this plan, kept in `tooling/` | Repeatable measurements in later reports | Nothing new |
| B7 | **Fonts (largest transfer)**: keep `font-display: swap` (already set); preload only the primary Arabic weight; take official **WOFF2** files where upstream publishes them; serve with compression on the Rails host | WOFF2 is typically about 40–50% smaller than TTF; exact gain to be measured. No subsetting, because a subset is a modified font and "Plex" is a Reserved Font Name under the OFL | Owner approval (D8). Server compression is Phase 5 (FD-03) |

**Not proposed:**
- replacing React with Preact (compatibility risk with React Aria);
- dropping React Aria (its dialogs and fields carry the accessibility guarantees);
- a CDN for fonts (self-hosting is the Phase 2 decision).

**Order:** B1, B5 and B6 come first in Phase 3, so the Organization screens are measured from day one. B2 and
B4 follow. B3 and B7 wait for approval.

## 12. Backend reports that affect Phase 3

| ID | Class | Severity | Effect on Phase 3 |
|---|---|---|---|
| [BB-001](../backend-bugs/BB-001-branch-create-update-not-audited.md) | Confirmed bug | Medium | 3asb makes no "recorded in audit history" claim for branch create or edit |
| [BB-002](../backend-bugs/BB-002-branch-write-failures-reported-as-rule-violations.md) | Suspected bug | Low | A transient branch failure looks like a rule refusal, with no retry offered |
| [CG-001](../backend-bugs/CG-001-untyped-standard-success-payloads.md) | Contract gap | Medium | Delete results are read for status only |
| [CG-003](../backend-bugs/CG-003-permission-names-not-in-contract.md) | Contract gap | Medium | Write actions follow the list permission; Rails decides |
| [CG-004](../backend-bugs/CG-004-department-delete-unassigns-employees.md) | Contract gap | Medium | The department delete dialog warns that employees are unassigned |
| [CG-005](../backend-bugs/CG-005-branch-lifecycle-reason-and-refusals-undocumented.md) | Contract gap | Medium | Reason marked required from prose; refusals shown as server messages |
| [CG-006](../backend-bugs/CG-006-branch-input-cannot-clear-optional-fields.md) | Contract gap | Low | Fields are cleared with `""`; `null` and `""` both display as "Not set"; the type is always chosen explicitly |
| [CG-007](../backend-bugs/CG-007-organization-list-and-meta-details-undocumented.md) | Contract gap | Low | Sorts limited to documented keys; the holiday year comes from the URL |
| [CG-008](../backend-bugs/CG-008-api-messages-follow-account-locale-not-ui.md) | Contract gap | Medium | Server messages are language-tagged and may differ from the UI language |

None of these blocks Phase 3. Each is handled by showing the API as it is, not by inventing behaviour.

## 13. Open decisions for the owner

| # | Decision | Recommendation |
|---|---|---|
| D1 | Department delete: show how many employees will be unassigned? It needs the documented `listEmployees?filter[department_id]=…&per_page=1` and is shown only to users who hold `view_employees` | **Yes.** It uses only documented data and makes CG-004's effect visible. Without `view_employees`, the warning is shown without a number |
| D2 | Include permanent deletes (branch, department, holiday) in Phase 3, or ship lifecycle (deactivate) only first? | **Include**, behind confirmation dialogs (and a reason for branches), because the API offers them and Rails enforces the rules |
| D3 | Default list filter | **Active** for branches, departments and job titles, with All and Inactive one choice away |
| D4 | Link from branch detail to the Rails branch screen for POS terminals and warehouse association (FD-19) | **Yes**, as a plain same-origin link to the Work Pulse branch page, labelled as opening the existing screens. The exact path is confirmed against Rails routes at implementation |
| D5 | Holiday date input | **React Aria `DateField`** (segmented, locale-aware, no calendar popover). It needs `@internationalized/date` declared as a direct dependency at **3.12.4**, the version React Aria 1.23.0 already installs (no new package downloaded). Alternative: native `<input type="date">` (no dependency, but the browser decides digits and direction, which may conflict with FD-17) |
| D6 | Precompiled ICU messages (B3) | **Approve one of:** `@formatjs/cli` as a dev dependency, or `@formatjs/icu-messageformat-parser` **3.5.23** (already installed through react-intl; it ships the `no-parser` build B3 relies on) declared as a direct dev dependency with a small script in `tooling/`. Defer if not wanted now; B1, B2, B4, B5 and B6 need nothing |
| D7 | List density and table spacing | Add them to the **provisional** `layout.css`, labelled as not brand tokens, until the brand defines spacing (architecture §11.4) |
| D8 | Fonts: switch to official WOFF2 files (IBM publishes web fonts for Plex; Readex Pro's upstream to be checked) and preload one weight | **Investigate and report** before any change. Font files are brand assets, so they change only with approval |
| A1 | Assumption to confirm: the holiday screen's default year is the year of `/me` `business.business_date` (the API's own default is "the current business year") | Confirm, or say what a business year means if it differs |

## 14. Implementation order (after approval)

1. **Groundwork:**
   - lazy routes (B1), budgets (B5), size report (B6);
   - `packages/core/src/lists.ts`;
   - shared components (§8.2), the organization catalogs, the fake backend extended.
2. **Job titles:** the smallest resource, to prove the list and dialog pattern.
3. **Departments:** adds delete and the CG-004 warning.
4. **Holidays:** adds the year URL and the date field.
5. **Branches:** list, detail, form, lifecycle dialogs and link-out.
6. **Close-out:**
   - the E2E suite, axe, viewports and screenshots;
   - B2 and B4, plus B3 and B7 if approved;
   - docs "as built" and the backend reports updated;
   - the final report.

Then stop and wait for owner approval, as in Phases 1 and 2. No commits or pushes unless asked.
