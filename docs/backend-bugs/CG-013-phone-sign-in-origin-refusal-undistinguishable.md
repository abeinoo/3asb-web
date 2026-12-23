# CG-013: Phone sign-in refuses the 3asb origin, and the 403 does not say why

| Field | Value |
|---|---|
| **Bug ID** | `CG-013` |
| **Class** | API contract gap (with a configuration mismatch) |
| **Severity** | High (see README): phone sign-in cannot be completed from the 3asb web app wherever the trusted origin is not the app's own origin |
| **Status** | Open. Production part fixed in Work Pulse code (PR #300, merge `e20d8ccd`, 2026-12-23; **not deployed**). Local development origin and the machine-readable reason await owner decisions |
| **Affected endpoint** | `POST /api/v1/auth/phone_otp` (`startPhoneOtpSignIn`). The same origin check guards `…/resend`, `…/session`, `…/tokens` and the phone realm's writes |
| **Contract** | Pinned client Work Pulse `c403091f`: `docs/api/openapi.yaml` lines 2339–2371 (`"403": StandardFailure`, line 2368), `docs/api/authentication.md` lines 107–108. Code read at Work Pulse `origin/main` `0bc315f5`: `app/controllers/concerns/api/phone_cookie_realm.rb` lines 160, 218 and 262; `config/phone_sign_in.yml` lines 15 and 21 |
| **Found** | 2026-12-23, local development: "Your session changed in another tab or window" on the phone number screen of `http://localhost:5173/sign-in` |

## Summary

Work Pulse accepts phone sign-in requests only when the browser's `Origin` equals one configured value, byte for
byte. Where the 3asb web app runs on another origin, every phone code request is refused with `403 forbidden`, before
any session or account is looked at. The response body carries no reason, so the frontend cannot tell this refusal
from a stale CSRF token. 3asb showed "Your session changed in another tab or window. Sign in again." for it, which was
untrue: the start uses no session and no CSRF token.

Three places were affected:

| Where | Browser `Origin` | Trusted origin | Result |
|---|---|---|---|
| Production, Work Pulse before PR #300 | `https://3asb.com` (FD-32, FD-48) | `https://workpulse.info` (old O9, tied to `APP_HOST`) | Every phone start `403`. **Fixed in code by PR #300** (`trusted_origin: https://3asb.com`), not deployed |
| Local development (Vite `5173` → Rails `3000`) | `http://localhost:5173` | `http://localhost:3000` (default of `PHONE_SIGN_IN_ORIGIN`) | Every phone start `403`. **Open** |
| 3asb frontend | — | — | The `403` was shown as "session changed". **Fixed in 3asb** (this change, FD-49) |

## Preconditions

- Local development only: Work Pulse in `development` on `127.0.0.1:3000`, the 3asb dev server on `5173`, which
  proxies `/api` to it without rewriting `Origin` (`apps/web/vite.config.ts`, `changeOrigin: false`).
- `PHONE_SIGN_IN_ORIGIN` not set, so `trusted_origin` is `http://localhost:3000`.
- A clean browser profile: no cookies, no local or session storage, one tab. Signed out.
- Phone sign-in does not need to be switched on: the origin is checked first. Nothing can be sent (no live phone
  channel in development).

## Steps to reproduce

1. Open `http://localhost:5173/sign-in` in a clean profile. `GET /api/v1/me` answers `401 unauthenticated`, which is
   normal and shows nothing.
2. Type a synthetic mobile number and press Continue.
3. The app sends `POST /api/v1/auth/phone_otp` with `Origin: http://localhost:5173`, `Sec-Fetch-Site: same-origin`,
   no cookie, no `X-CSRF-Token`, no realm header.

Without the browser:

```sh
curl -s -X POST http://localhost:5173/api/v1/auth/phone_otp \
  -H 'Origin: http://localhost:5173' -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"phone":"+2010XXXXXXXX"}'
```

## Expected behavior

- A browser on an origin the owner approved for 3asb can start phone sign-in.
- A refused origin is answered in a way a client can recognise without guessing: the contract names a reason, as it
  does for `otp.*` and `auth.*` failures (`details[].code`).
- An origin that is not approved stays refused. Nothing is derived from `Host`, `X-Forwarded-Host` or the request
  itself, and no wildcard is accepted (Work Pulse `phone_otp_sign_in.md` §8.5.1, §2.13).

## Actual behavior

- `403`, standard envelope, `error.code: "forbidden"`, `error.details: []`, message `api.errors.csrf_refused` ("This
  request needs a valid CSRF token for the signed-in session."). The message names CSRF although no CSRF token is
  involved in the start.
- The reason exists only in the server log: `{"event":"api.phone_cookie_origin_refused", "controller":
  "api/v1/auth/phone_otps", "action":"create", "user_id":null, "request_id":"<request-id>"}`.
- The contract documents the `403` only as a generic `StandardFailure` (openapi line 2368), and `authentication.md`
  line 107 says "Need an exact `Origin` … else `403`" without a reason code.

## Evidence (sanitized)

Response to the start, local development, 2026-12-23 (request id replaced):

```json
{ "success": false,
  "error": { "code": "forbidden", "message": "This request needs a valid CSRF token for the signed-in session.", "details": [] },
  "request_id": "<request-id>", "message": "This request needs a valid CSRF token for the signed-in session.", "errors": [] }
```

Work Pulse `log/development.log`, the same request:

```
{"event":"api.phone_cookie_origin_refused","controller":"api/v1/auth/phone_otps","action":"create","user_id":null,"request_id":"<request-id>"}
{"event":"api.request","request_id":"<request-id>","method":"POST","path":"/api/v1/auth/phone_otp","status":403,"duration_ms":3.0}
```

Six such refusals were in the development log on 2026-12-23, all `phone_otps#create` with `user_id: null`. No other
kind of phone refusal appeared.

The same Rails code, run in its `test` environment with `PHONE_SIGN_IN_ORIGIN` equal to the 3asb dev server's
origin, completes phone sign-in end to end (real-Rails E2E `e2e/phone-sign-in.spec.ts`, 4/4, 2026-12-23).

## Ruling out the frontend

- A raw `curl` with the browser's `Origin` and no 3asb code gets the same `403`.
- A clean browser profile, no cookies and no storage, a single tab: so no stale cookie, no other tab and no session
  generation is involved. The `3asb.session` BroadcastChannel only carries `signed-in` / `signed-out` and cannot
  produce this message.
- The client calls `/api` on its own origin and never sets `Origin` (FD-32, FD-48). The vendored client is unmodified.
- With the trusted origin set to the page's origin (test environment), the same frontend code signs in.

## Frontend impact

- **Fixed in 3asb (FD-49):** a `403` on the phone **start** now says "Sign-in by code isn't available here right
  now." (Arabic draft, needs native review), with the reference, instead of "session changed". Code:
  `apps/web/src/screens/SignInScreen.tsx`, `sendPhoneCode`; key `phoneCode.unavailableHere`.
- **Unchanged on purpose:**
  - password login's `403` (`POST /auth/login`) still says "session changed": there it is the Rails CSRF refusal;
  - the phone code step's `403` (`POST /phone_otp/session`) still asks to sign in again, as before;
  - email code and Google keep their handling.
- **Workaround that remains:** because the body has no reason, 3asb shows the same neutral words for **every** `403`
  on the start (origin, Fetch Metadata). If Work Pulse ever returns `403` on the start for another reason, 3asb would
  show the same words.
- **No password fallback on 403.** Only `404` (phone sign-in offered nowhere) opens the temporary password step
  (FD-46 point 5). A refused origin therefore leaves a phone user with an error, not with the password step. This is
  intended: a misconfiguration must be visible, not hidden behind passwords.
- **Release order:** if this frontend reaches an environment whose Work Pulse trusts a different origin, every phone
  user sees the error. Work Pulse PR #300 must be deployed before, or together with, the 3asb release that contains
  phone sign-in (`a92cc68` and later).

## Suggested backend investigation

For Work Pulse to decide; suggestions, not fixes:

- `Api::PhoneCookieRealm#refuse_phone_request` (`phone_cookie_realm.rb` line 262): add a machine-readable reason to
  the `403`, for example `details: [{ code: "auth.origin_refused" }]`, distinct from the CSRF refusals
  (`api.csrf_refused`, `api.login_csrf_refused`), and a message that does not mention CSRF. Document it under
  `startPhoneOtpSignIn` (and the other phone operations) in `openapi.yaml`.
- Whether a refusal before any account lookup can name its reason without weakening D1 (it depends only on the
  request's origin, never on the number).
- `config/phone_sign_in.yml` development value: today `http://localhost:3000`, which is Rails' own pages, not the 3asb
  dev server.

## Acceptance criteria

- [x] Production trusts the 3asb web origin `https://3asb.com`, literally, fail-closed, with no wildcard and no value
      taken from the request (Work Pulse PR #300, `e20d8ccd`).
- [ ] Work Pulse PR #300 is deployed before or together with a 3asb release that offers phone sign-in.
- [ ] A refused origin on any phone endpoint returns a documented, machine-readable reason that differs from every
      CSRF refusal, and the OpenAPI entries list it.
- [ ] The answer to a refused origin is the same for every number (no account information).
- [ ] The local development setup for 3asb (Vite on `localhost:5173`) has a documented, approved way to start phone
      sign-in, without broadening production trust.
- [ ] `https://workpulse.info` keeps working for what it serves (Rails pages, admin, links in emails), which does not
      use the phone sign-in cookie.
- [x] 3asb no longer shows "session changed" for a refused phone start (FD-49).
- [ ] When the reason code exists, 3asb uses it after the next client sync and can drop the "every 403" assumption.

## Owner decisions still open

1. **Local development origin.** Choose one (or another):
   - set `PHONE_SIGN_IN_ORIGIN=http://localhost:5173` when Work Pulse runs as the backend of the 3asb dev server, and
     document it;
   - or change the development default in `config/phone_sign_in.yml` to the 3asb dev server's origin;
   - or keep phone sign-in out of the shared development server and use only the test-environment stack
     (`apps/web/e2e/README.md`, "Phone sign-in").

   Development offers no live phone channel anyway (CG-011-D5), so even with a matching origin the start answers `404`
   there and 3asb opens the password fallback.
2. **More than one production origin.** §2.13 approves exactly one: `https://3asb.com`. `https://www.3asb.com` is
   refused unless separately approved; `https://workpulse.info` is not trusted for phone sign-in. If any other origin
   must ever start phone sign-in, it needs an explicit owner-approved list, compared exactly. No wildcard, and nothing
   derived from the request.
3. **The reason code.** Whether Work Pulse adds a machine-readable reason to the origin refusal, and its name.

## History

- 2026-12-23: opened as an API contract gap after reproducing the "session changed" message in a clean profile on
  local development. Production origin found already fixed in Work Pulse PR #300 (merged 2026-12-23, not deployed).
  3asb's wording for the refused start fixed (FD-49). Documentation only on the Work Pulse side; no backend,
  configuration, database or production change.
