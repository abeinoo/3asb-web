# CG-002: A CSRF refusal cannot be told apart from a permission refusal

| Field | Value |
|---|---|
| **Bug ID** | `CG-002` |
| **Class** | API contract gap (confirmed at runtime 2026-12-16) |
| **Severity** | Low |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | Every browser write under `/api/v1`, including `POST /api/v1/auth/login` (`loginWithSession`) and `DELETE /api/v1/auth/logout` (`logoutSession`) |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/openapi.yaml` lines 654–680; `docs/api/conventions.md` §4 |
| **Found** | 2026-12-16, while designing Phase 2 error handling |

## Preconditions

- A browser request (it sends `Origin` or `Sec-Fetch-*` headers) to a write operation.
- A missing or stale CSRF token, for example after another tab signed in again and rotated it.

## Steps to reproduce

Against a local Rails at the pinned commit, with no real credentials:

1. `GET /api/v1/auth/csrf` to start a session and get a token.
2. Send a write with `Origin: http://localhost:3000` and a wrong `X-CSRF-Token`, for example `POST
   /api/v1/auth/login` with placeholder credentials.
3. Separately, sign in as a user without a permission and call a standard-contract write that Pundit refuses.
4. Compare the two 403 responses.

Reproduced on 2026-12-16 against local Work Pulse at the pinned commit (separate synthetic database), with a browser `fetch` from the app origin: `apps/web/e2e/contract.spec.ts`, test "CG-002".

## Expected behavior

A client can tell from the response which recovery applies:
- **Stale CSRF token:** re-read the token and let the user resubmit.
- **Not permitted:** show "not allowed", and resubmitting will not help.

## Actual behavior

Both arrive as HTTP 403. On a standard-contract endpoint both carry `error.code: "forbidden"`; on a legacy
endpoint the CSRF refusal carries no code at all (observed, see Evidence). The only CSRF-specific signal is the
localized `message` text, which a client must not parse.

```ruby
# app/controllers/api/v1/base_controller.rb 90–95
def render_csrf_refused
  message = I18n.t("api.errors.csrf_refused")
  return render_api_error(:forbidden, message: message) if standard_api_contract?

  render_error(message, status: :forbidden)
end
```

`conventions.md` §4 lists `forbidden` as raised from `Pundit::NotAuthorizedError` only, so the conventions
document omits CSRF as a source. The login operation documents its 403 as CSRF-only (`openapi.yaml` line 680),
but other write operations document 403 as permission only.

## Evidence (sanitized)

Runtime, 2026-12-16 (values replaced by their types; no token, cookie or personal data). The same signed-in staff user, without a Permission Role:

```json
{
  "csrfRefused": {
    "request": "DELETE /api/v1/auth/logout, X-CSRF-Token: <wrong token>, browser headers",
    "status": 403,
    "body": { "success": false, "message": "string", "errors": [] }
  },
  "permissionRefused": {
    "request": "GET /api/v1/branches (listBranches requires manage_branches)",
    "status": 403,
    "body": { "success": false, "error": { "code": "forbidden", "message": "string", "details": [] },
              "request_id": "string", "message": "string", "errors": [] }
  }
}
```

- The CSRF refusal on a legacy endpoint carries **no code at all**, only the localized `message`. On a standard endpoint the code would read `forbidden` (base_controller line 92), the same as a Pundit refusal.
- **`logoutSession` documents only `200` and `401`** (`openapi.yaml`, `logoutSession` responses). The `403` above is not in the contract.

From the code and contract:

- `openapi.yaml` 654–658 (`loginWithSession`): "must carry the CSRF token of its own session … or it is answered
  403 before any credential is checked."
- `conventions.md` §4 table: `forbidden | 403 | Pundit::NotAuthorizedError`.
- `config/locales/en.yml` 3523 `api.errors.csrf_refused`. The message is the only CSRF-specific signal.

## Ruling out the frontend

The probe uses a raw `fetch` from the app's origin, so no 3asb UI code shapes the request or reads the
response. It ran against local Work Pulse at the pinned commit with synthetic accounts, never production.

## Frontend impact

What Phase 2 does (no backend defect is hidden; the UI says what it cannot know):
- **Sign-in (`loginWithSession`):** the contract documents its 403 as a CSRF refusal only, so a 403 there shows
  "Your session changed in another tab or window. Sign in again." The next attempt reads a fresh token.
- **Sign-out (`logoutSession`):** the 403 is undocumented. 3asb re-reads the CSRF token and shows a general
  "We couldn't sign you out" message. It never retries the write automatically, because writes are not
  idempotent. The next press works (covered by a component test).
- **Later write screens (Phases 3 and 4):** a 403 cannot be classed, so the message will have to cover both
  causes, and every refused write will cost one extra `GET /auth/csrf`.

## Suggested backend investigation

- Consider a distinguishing signal that keeps HTTP 403. One option: `error.details: [{ code: "csrf_invalid" }]`
  in the standard envelope, and an equivalent field in the legacy one. Another option is a separate
  `error.code`, if adding a code to the enum is acceptable.
- Document CSRF refusal as a source of 403 in `conventions.md` §4, and on the shared 403 responses in
  `openapi.yaml`.

## Acceptance criteria

- [ ] A CSRF refusal and a Pundit refusal on the same endpoint can be told apart by a documented field, not by
      message text.
- [ ] `conventions.md` and `openapi.yaml` name CSRF refusal as a cause of 403, including on `logoutSession`.
- [ ] 3asb replaces the combined message with two specific ones after the next client sync.

## History

- 2026-12-16: opened as an API contract gap, from reading the code.
- 2026-12-16: confirmed at runtime (Phase 2 Playwright suite). Added the undocumented `403` on `logoutSession`.
