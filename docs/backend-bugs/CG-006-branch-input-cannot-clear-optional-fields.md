# CG-006: The branch input schema cannot clear an optional field, and its defaults are undocumented

| Field | Value |
|---|---|
| **Bug ID** | `CG-006` |
| **Class** | API contract gap |
| **Severity** | Low |
| **Status** | Open, awaiting owner review; confirmed at runtime |
| **Affected endpoint** | `POST /api/v1/branches` (`createBranch`), `PATCH /api/v1/branches/{id}` (`updateBranch`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 186–213 (`Branch`, `BranchInput`) |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

- Local Work Pulse at the pinned commit, on the synthetic database `work_pulse_3asb_e2e`.
- Signed in as the synthetic owner. One probe branch with an address.

## Steps to reproduce

1. `PATCH /branches/<id>` with `{"branch":{"address":null}}`.
2. `PATCH /branches/<id>` with `{"branch":{"address":""}}`.
3. `POST /branches` with `{"branch":{"name":"<name>"}}`, sending no `branch_type` and no `radius_meters`.

## Expected behavior

`Branch` (the output) declares `address`, `phone_number`, `latitude`, `longitude` and `radius_meters` as
nullable. `BranchInput` (the input) declares them non-nullable (`type: string` / `integer`). A typed client can
therefore never clear them: `null` is not allowed, and the contract does not say what `""` does.

## Actual behavior

- Step 1: `200`, `address: null`. The server accepts `null`, which the input schema forbids.
- Step 2: `200`, `address: ""`. An empty string is stored as-is, not as `null`. A branch can then have
  `address: null` or `address: ""`, depending on the client.
- Step 3: `201` with `branch_type: "sales"` and `radius_meters: 100`. The contract states neither default.
  `Branch` requires `branch_type`, `BranchInput` does not, and no request field is marked required.

## Evidence (sanitized)

```text
PATCH /branches/<id-3> {"branch":{"address":null}} -> 200 {"data":{"address":null,...}}
PATCH /branches/<id-3> {"branch":{"address":""}}   -> 200 {"data":{"address":"",...}}
POST  /branches {"branch":{"name":"x"}}            -> 201 {"data":{"name":"x","branch_type":"sales","radius_meters":100,...}}
```

```ts
// packages/api/src/schema.d.ts (generated, unmodified)
BranchInput: { name?: string; branch_type?: "sales" | ...; address?: string; phone_number?: string;
               geolocation_enabled?: boolean; latitude?: string; longitude?: string; radius_meters?: number; };
```

## Ruling out the frontend

A standalone Node script against local Rails, with synthetic data. The generated type is the unmodified
byte copy.

## Frontend impact

- To clear an address or phone number, 3asb sends `""`, the only value the type allows. It will not patch
  the type to send `null`. As a result, branches edited in 3asb store `""`, while branches edited elsewhere may
  store `null`.
- 3asb shows `null` and `""` the same way, as "Not set". This is presentation only.
- The create form preselects no branch type and asks the user to choose one. It does not rely on the
  undocumented `sales` default.
- `radius_meters` is shown as the server returns it, even when geolocation is off.

## Suggested backend investigation

- Make the optional `BranchInput` fields nullable (`type: [string, "null"]`), and document that `null` clears
  them.
- Normalize blank strings to `null` (for example `normalizes :address, with: ->(v) { v.presence }`), or document
  that `""` is stored.
- Document the defaults for `branch_type` and `radius_meters`, or mark `name` and `branch_type` as required on
  create.

## Acceptance criteria

- [ ] The regenerated `BranchInput` lets a client clear each optional field without a cast.
- [ ] Blank and cleared values are stored one way, and the contract says which.
- [ ] Required create fields and server defaults are in the schema.

## History

- 2026-12-16: opened as an API contract gap; confirmed at runtime on local Work Pulse with synthetic data.
