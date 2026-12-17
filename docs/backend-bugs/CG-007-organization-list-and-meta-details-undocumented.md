# CG-007: Organization lists: sort values, search limits and `meta.year` are prose or missing; one undocumented status

| Field | Value |
|---|---|
| **Bug ID** | `CG-007` |
| **Class** | API contract gap |
| **Severity** | Low |
| **Status** | Open, awaiting owner review; items 1–3 confirmed at runtime |
| **Affected endpoint** | `GET /api/v1/branches` (`listBranches`), `GET /api/v1/departments` (`listDepartments`), `GET /api/v1/job_titles` (`listJobTitles`), `GET /api/v1/holidays` (`listHolidays`), `POST /api/v1/branches` (`createBranch`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 899–940, 1080–1105, 1202–1227, 1296–1317; `docs/api/conventions.md` §6–7 |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

- Local Work Pulse at the pinned commit, on the synthetic database `work_pulse_3asb_e2e`.
- Signed in as the synthetic owner.

## Steps to reproduce

1. `GET /branches?sort=address`, `GET /departments?sort=created_at`, `GET /departments?filter[branch_type]=sales`.
2. `GET /holidays`, `GET /holidays?year=abc`, `GET /holidays?page=1&per_page=1`.
3. Read the `sort` and `q` parameter schemas of the four list operations, and `StandardSuccess.meta`.
4. Read `createBranch`'s responses and its controller action.

## Expected behavior

A client builds list controls from the contract: which sort keys exist, with or without `-`; how long `q` may
be; and which `meta` fields a list returns.

## Actual behavior

1. **Sort keys.** `sort` is `{ type: string, example: name }` on every list. The allowed keys are in prose for
   branches only ("Sorts: `name`, `created_at`"). For departments and job titles the only key, `name`, appears
   only as the example. Unknown keys are refused, which matches `conventions.md` §7:
   `400 bad_request, details[0] = { field: "sort", code: "unknown_sort" }`.
2. **`q` limit.** `conventions.md` §7 caps `q` at 100 characters. The parameter schemas have no `maxLength`.
3. **`listHolidays`.**
   - It returns `meta: { year: <n> }`. The 200 description mentions it ("(meta.year)"), but
     `StandardSuccess.meta` declares only `pagination`, so the generated type has no `year`.
   - `year=abc` gets `400 bad_request` with empty `details`. The accepted range (1900–9999, from the
     controller) is undocumented.
   - `page` and `per_page` are accepted and ignored: the whole year comes back with no pagination. The
     contract doesn't list them, so this is consistent, but a client may want to know.
4. **`createBranch` 404.** The operation documents `404`, but the create action finds no record by id, so no
   path returns 404. A typed client would handle a response that cannot occur.

## Evidence (sanitized)

```text
GET /branches?sort=address               -> 400 {"error":{"code":"bad_request","details":[{"field":"sort","code":"unknown_sort","message":"Unsupported sort: address."}]}}
GET /departments?sort=created_at         -> 400 {"error":{"code":"bad_request","details":[{"field":"sort","code":"unknown_sort",...}]}}
GET /departments?filter[branch_type]=... -> 400 {"error":{"code":"bad_request","details":[{"field":"filter[branch_type]","code":"unknown_filter",...}]}}
GET /holidays                            -> 200 {"data":[],"meta":{"year":2026}}
GET /holidays?year=abc                   -> 400 {"error":{"code":"bad_request","message":"The request is invalid.","details":[]}}
GET /holidays?page=1&per_page=1          -> 200 {"data":[],"meta":{"year":2026}}
```

## Ruling out the frontend

A standalone Node script against local Rails, with synthetic data, plus contract reading.

## Frontend impact

- 3asb's list URLs allow only sort keys documented somewhere:
  - branches: `name` and `created_at`, from the prose;
  - departments and job titles: `name`, from the example. Descending order uses `-`, per `conventions.md` §7.
  These lists live in `apps/web`, each quoting its source, as the Phase 2 navigation does.
- The search field limits input to 100 characters, per `conventions.md` §7.
- The holiday year comes from the URL, which the user chose. 3asb does not read `meta.year`, because the type
  does not declare it. Year navigation is limited to the documented integer, and a 400 shows the generic error.
- `createBranch`'s 404 is handled by the generic not-found error; no special screen is built.

## Suggested backend investigation

- Generate `sort` as an `enum` from each `Api::ListQuery` (both `key` and `-key`). Add `maxLength: 100` to `q`.
- Add `meta.year` to `listHolidays`'s 200 schema (an `allOf` on `meta`), and document the `year` range.
- Remove `404` from `createBranch`, or document when it occurs.

## Acceptance criteria

- [ ] The regenerated types make an unknown sort key a type error.
- [ ] `listHolidays`' `meta.year` is typed.
- [ ] Every documented status of `createBranch` can occur.

## History

- 2026-12-16: opened as an API contract gap.
