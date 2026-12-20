# CG-001: 34 operations return success data the contract leaves untyped

| Field | Value |
|---|---|
| **Bug ID** | `CG-001` |
| **Class** | API contract gap |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | 34 operations, listed below |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 362–372, 635–645 |
| **Found** | 2026-12-16, while preparing Phase 2 (session and shell) |

## Preconditions

None. This is a finding from reading the contract and the generated client. No request was sent.

## Steps to reproduce

1. In 3asb, open `packages/api/src/schema.d.ts`, the byte copy of the generated client at the pinned commit.
2. Look up `components["schemas"]["StandardSuccess"]`: `data` is `unknown`.
3. For each operation below, the success response is `StandardSuccess` with no `data` schema, through the
   shared `StandardOk` or `OtpChallenge` response component or inline.

## Expected behavior

Every success response that returns data a client needs names that data's schema, as `listAdvances` does:

```yaml
# openapi.yaml 2371–2378 (listAdvances)
"200":
  description: Standard success envelope with Advance items.
  content:
    application/json:
      schema:
        allOf:
          - $ref: "#/components/schemas/StandardSuccess"
          - properties: { data: { type: array, items: { $ref: "#/components/schemas/Advance" } } }
```

## Actual behavior

`StandardSuccess.data` is declared as `{}` (any value), and these operations add nothing to it. Some
describe the fields in prose; others not at all. The generated type for `data` is `unknown`, so a typed
client cannot read any field without an unchecked cast.

```yaml
# openapi.yaml 362–367
StandardSuccess:
  type: object
  required: [success, data, meta, request_id]
  properties:
    success: { type: boolean, const: true }
    data: {}

# openapi.yaml 635–637
StandardOk:
  description: Standard success envelope.
  content: { application/json: { schema: { $ref: "#/components/schemas/StandardSuccess" } } }

# openapi.yaml 2384–2390 (getAdvance)
get:
  operationId: getAdvance
  summary: One advance
  x-contract: standard
  responses:
    "200": { $ref: "#/components/responses/StandardOk" }
```

`components.schemas.Advance` exists (line 495) and `listAdvances` uses it, but `getAdvance` does not.

### Operations whose data a client needs

| Method | Path | operationId | How the data is described |
|---|---|---|---|
| GET | `/api/v1/auth/csrf` | `getCsrfToken` | Prose only: `data: { csrf_token, header, param }` |
| GET | `/api/v1/advances/{id}` | `getAdvance` | Not described |
| GET | `/api/v1/employee_requests/attendance_for_date` | `getRequestAttendanceForDate` | Inline `StandardSuccess`, no data schema |
| GET | `/api/v1/auth/sessions` | `listApiSessions` | `StandardOk` |
| POST | `/api/v1/auth/tokens` | `createApiTokens` | `StandardOk` |
| POST | `/api/v1/auth/tokens/refresh` | `refreshApiTokens` | `StandardOk` |
| POST | `/api/v1/auth/activation` | `startActivation` | `OtpChallenge`, prose only |
| POST | `/api/v1/auth/activation/resend` | `resendActivationCode` | `OtpChallenge`, prose only |
| POST | `/api/v1/auth/activation/verify` | `verifyActivationCode` | `StandardOk` |
| POST | `/api/v1/auth/activation/complete` | `completeActivation` | `StandardOk` |
| POST | `/api/v1/registration_links/resolve` | `resolveRegistrationLink` | `StandardOk` |
| POST | `/api/v1/registration_requests` | `createRegistrationRequest` | `OtpChallenge`, prose only |
| POST | `/api/v1/registration_requests/resend` | `resendRegistrationCode` | `OtpChallenge`, prose only |
| POST | `/api/v1/registration_requests/verify` | `verifyRegistrationRequest` | `OtpChallenge`, prose only |
| POST | `/api/v1/me/contact_changes` | `startContactChange` | `OtpChallenge`, prose only |
| POST | `/api/v1/me/contact_changes/resend` | `resendContactChangeCode` | `OtpChallenge`, prose only |
| POST | `/api/v1/me/contact_changes/confirm` | `confirmContactChange` | `StandardOk` |
| POST | `/api/v1/me/contact_verifications` | `startContactVerification` | `OtpChallenge`, prose only |
| POST | `/api/v1/me/contact_verifications/resend` | `resendContactVerificationCode` | `OtpChallenge`, prose only |
| POST | `/api/v1/me/contact_verifications/confirm` | `confirmContactVerification` | `StandardOk` |
| POST | `/api/v1/attendance_records/bulk` | `createAttendanceRecordsBulk` | Inline `StandardSuccess`, no data schema |
| POST | `/api/v1/adjustments/bulk` | `createAdjustmentsBulk` | Inline `StandardSuccess`, no data schema |
| POST | `/api/v1/adjustments/bulk_approve` | `bulkApproveAdjustments` | Inline `StandardSuccess`, no data schema |
| POST | `/api/v1/adjustments/bulk_reject` | `bulkRejectAdjustments` | Inline `StandardSuccess`, no data schema |
| POST | `/api/v1/employee_requests/bulk_pay` | `bulkPayEmployeeRequests` | Inline `StandardSuccess`, no data schema |
| PATCH | `/api/v1/employee_requests/{id}/pay` | `payEmployeeRequest` | Inline `StandardSuccess`, no data schema |

### Operations where untyped data is probably intended (deletes and revokes)

A client needs only the status from these. The contract should still say so, for example `data: { type: "null" }`,
if that is what the server sends.

| Method | Path | operationId |
|---|---|---|
| DELETE | `/api/v1/adjustments/{id}` | `deleteAdjustment` |
| DELETE | `/api/v1/attendance_records/{id}` | `deleteAttendanceRecord` |
| DELETE | `/api/v1/branches/{id}` | `deleteBranch` |
| DELETE | `/api/v1/departments/{id}` | `deleteDepartment` |
| DELETE | `/api/v1/holidays/{id}` | `deleteHoliday` |
| DELETE | `/api/v1/auth/sessions` | `revokeAllApiSessions` |
| DELETE | `/api/v1/auth/sessions/{id}` | `revokeApiSession` |
| DELETE | `/api/v1/auth/tokens/current` | `revokeCurrentApiSession` |

## Evidence (sanitized)

The generated type in `packages/api/src/schema.d.ts` (sha256 `5c96155f…72f84c9`, identical to Work Pulse at
the pinned commit):

```ts
StandardSuccess: {
    /** @constant */
    success: true;
    data: unknown;
    meta: { pagination?: components["schemas"]["Pagination"] };
    request_id: string;
};
```

The vendored web client (`packages/api/src/web-client.ts`, upstream `clients/api-client/src/index.ts`) already
casts to read the CSRF token, because the type gives it nothing:

```ts
const body = (await response.json()) as { data?: { csrf_token?: string } };
return body.data?.csrf_token ?? null;
```

The list was produced by scanning `openapi.yaml` for success responses (`200`, `201`, `202`) that resolve to
`StandardSuccess` without a `data` schema.

## Ruling out the frontend

This is a contract finding, not a runtime one. The schema and client are byte copies of Work Pulse
(`npm run api:check` passes), and no 3asb code is involved.

## Frontend impact

- **Phase 2 (session):** `getCsrfToken`. 3asb relies on the upstream client's cast of `data.csrf_token`,
  which the prose documents. Activation (`startActivation` … `completeActivation`) cannot be built as a typed
  flow. It is needed only where `features.otp` is on.
- **Phase 4 (workforce):** `getAdvance` (advance detail), `getRequestAttendanceForDate`, the bulk adjustment and
  attendance writes, and the pay operations. 3asb will not read fields from these responses until they are
  documented. That rule comes from the owner's instruction "never assume undocumented response fields". So:
  - Advance detail would have to reuse the list row from `listAdvances`.
  - Bulk and pay results can show only success or failure, not per-item outcomes.
- **Native (later):** the token and session operations, which a mobile app needs.

## Suggested backend investigation

- For each operation, compare the serializer or the controller's `render_api_success` payload with the
  contract, and add a `data` schema in the `allOf` form that `listAdvances` uses.
- Give `OtpChallenge` a schema for the fields its description lists (`challenge_token`, `channel`,
  `destination_hint`, `expires_at`, `resend_available_at`, `resends_remaining`).
- Consider an OpenAPI lint rule that rejects a `StandardSuccess` response with no `data` schema, except for
  deletes that declare null data.

## Acceptance criteria

- [ ] Every operation in the first table has a `data` schema in `openapi.yaml`, and the regenerated
      `schema.d.ts` types its `data` as something other than `unknown`.
- [ ] Every operation in the second table declares what `data` holds, null included.
- [ ] `getAdvance` returns `components.schemas.Advance`, or its contract names the difference.
- [ ] After 3asb syncs the client at the new commit, `tsc` passes with no cast on these payloads.

## History

- 2026-12-16: opened as an API contract gap.
- 2026-12-16: `getCsrfToken` checked at runtime (local Work Pulse, synthetic data): `data` is `{ csrf_token, header, param }`, as the prose says. The gap is that the schema does not say it.
- 2026-12-16 (Phase 3 discovery): `deleteBranch`, `deleteDepartment` and `deleteHoliday` checked at runtime
  (local Work Pulse, synthetic data). Each returns `data: { id, deleted: true }` and `meta: {}`. 3asb's
  Organization screens use only the status (plan §4), so this does not block Phase 3.
- 2026-12-16 (authentication redesign): the onboarding operations read only prose-named fields, each checked at
  runtime (`apps/web/src/api/onboarding.ts`): `OtpChallenge.challenge_token` (required), `destination_hint` and
  `resend_available_at` (optional), and `verifyActivationCode`'s `activation_token` (required). A missing required
  field fails as `internal_error`. `resolveRegistrationLink`'s summary mentions "the business display name", but
  no field is named, so 3asb shows no business name and uses only the status.
- 2026-12-18 (re-pin to `0237bbfb`, FD-34):
  - **Partly fixed upstream.** The `OtpChallenge` response now has a schema, `OtpChallengeData`, so the operations
    above that answer with that response component are typed. `apps/web/src/api/onboarding.ts` still reads them through its runtime
    checks. Moving it to the generated type is a separate cleanup.
  - **New in the list.** `createGoogleSignInNonce` (`POST /api/v1/auth/google/nonce`) names
    `data = { nonce, purpose, expires_at }` only in prose. `apps/web/src/api/google.ts` requires `nonce` and reads
    `expires_at` if present.
  - **Documentation defect.** In `openapi.yaml` (line 661), the `OtpChallengeData.challenge_token` description is an
    unquoted flow-mapping value containing commas. YAML therefore truncates it to "Signed", and the generated type
    keeps only that word. The field's type, `string`, is still correct. Low severity.
