# Work Pulse: backend requirements for phone-first OTP sign-in

**Status:** Proposal from the 3asb frontend, for the Work Pulse owner to accept, change or reject. Nothing in it is
implemented. 3asb does not modify Work Pulse, its API contract or its database (FD-25, FD-26).
**Tracks:** [CG-011](../backend-bugs/CG-011-no-api-for-phone-first-otp-sign-in.md) (High). Related: CG-001, CG-009, CG-010.
**Read against:** Work Pulse `c59055c0`: `docs/architecture/otp_verification_architecture.md` (cited below as
"OTP §n") and `docs/architecture/otp_decision_register.md` ("D-n", "TQ-n").
**Date:** 2026-12-16.

## 1. What 3asb needs

The flow the owner asked for, in order:

1. The person enters a mobile number and picks SMS or WhatsApp.
2. Work Pulse sends a code to that number and verifies it **on the server**. This proves the person holds the phone.
3. Only after that does Work Pulse say what happens next:
   - an account with a password → enter the password (still required);
   - an account waiting for setup → set a password (activation);
   - no usable account → Get Started (join a business, or create one).
4. The password step is bound to that verification on the server. A client flag or query parameter never counts as proof.
5. "Forgot password" works by code.
6. "Create a new business" exists.

Steps 1 to 4 and 6 have no API today. Step 5 is designed but not built (OTP P4, blocked by TQ-11). See CG-011.

## 2. Constraint: reuse the existing OTP architecture

This spec adds **one purpose and three endpoints** to the engine Work Pulse already has. It adds no second OTP system.
Everything below reuses:

| Concern | Existing component |
|---|---|
| Challenges, codes, attempts, expiry | `Verification` engine, `Verification::Challenge`, `Verification::Codes` |
| Policy values (D17) | `Verification::Policy` |
| Anonymous starts and supersede | `OrganizationAccess::Identity::AnonymousChallenge` (`supersede_key` from the lookup key) |
| Signed challenge tokens | `OrganizationAccess::Identity::ChallengeToken` (purpose-scoped, 30 min) |
| Account lookup | `OrganizationAccess::Identity::AccountLookup` (`find_by_phone_login`; ambiguous = not found) |
| Sweep guard, CAPTCHA | `SignInResolution` (30 distinct identifiers per IP per hour), `Identity::Captcha`, `config/otp.yml` |
| Flags | `Identity::Flags`, `config/otp.yml` `flows.*`, `Business#settings["otp_flows"]` |
| Delivery, caps, breaker | `Messaging`, `Verification::DeliverCodeJob`, `messaging_deliveries`, `messaging_channel_states` |
| Grants | `User.generates_token_for` (OTP §5.8) |
| Error reasons | `Api::V1::Auth::OtpResponses` (`otp.<reason>` in `details[].code`) |
| Resend | `POST /api/v1/auth/challenges/resend` (OTP §13) |

All seven principles in OTP §2 apply unchanged. Section 7 below names the single place where this spec needs an
owner decision against one of them.

## 3. Sign-in by code

### 3.1 New purpose and flag

- Add `sign_in` to the challenge purposes and to `Identity::Flags` flows.
- Add `flows.sign_in: false` to `config/otp.yml`. It is off by default, like every flow (OTP §16).
- **Difference from the other flows:** no business is known at start, so the per-business override cannot decide
  whether the flow runs. Proposal: the global `flows.sign_in` plus a live phone channel enable the start. The
  per-business setting is checked at verify (§3.3).

### 3.2 Start

```
POST /api/v1/auth/sign_in            {identifier, channel}      → 202 {challenge_token, destination_hint, expires_at, resend_available_at}
```

- `identifier` is a phone number only. Email sign-in keeps the existing password path. `channel` is `sms` or
  `whatsapp`.
- Normalize the number as OTP §11 and CG-009 describe. Refuse a number outside the channel's `allowed_countries` with
  the documented `otp.invalid_destination`.
- **A real code is sent to the typed number whether or not it has an account.** The challenge has no subject. Its
  destination is the normalized number. This is the essential difference from activation: activation proves an
  account's stored contact, while this proves possession of a phone.
- No account lookup happens at start. The response, its timing and its visible limits are therefore identical for
  every number, with no decoy needed.
- Every limit in §6 applies, including CAPTCHA and the silent destination caps. When a silent cap is reached, nothing
  is sent and the response is unchanged (OTP §8).

### 3.3 Verify

```
POST /api/v1/auth/sign_in/verify     {challenge_token, otp_code} → 200 {next, sign_in_token?, activation_token?}
                                                                 | 422 otp.invalid | otp.expired | otp.locked | otp.not_found
```

In one transaction:

1. Consume the proof. Attempts, lockout and expiry follow `Verification::Policy`.
2. Resolve the account: `AccountLookup` on the proven, normalized number.
3. Return exactly one `next`:

| Resolved account | `next` | Token returned | Then |
|---|---|---|---|
| Active, has a password, business has `sign_in` on | `password` | `sign_in_token` (new grant, §3.4) | §3.4 |
| Active, no password (pending), business has activation on | `set_password` | `activation_token` (existing `:account_activation` grant) | Existing `activation/complete` (OTP §9.1, D6 by analogy) |
| None, ambiguous (shared number), deactivated, or business has the flow off | `get_started` | none, or a phone proof if §5 is approved | Join or create (§5) |

- `next` is disclosed **only** after a successful verification. A wrong, expired or locked code returns the same
  `otp.*` reasons for every number.
- **Open decision (owner):** a business with the flow off. This spec proposes `get_started`. The alternative is
  `password` with no `sign_in_token`, which sends the person to the ordinary login. That alternative would disclose
  the account.
- **Open decision (owner):** whether a successful sign-in verification marks that phone contact `verified`, as
  activation and recovery do (D2). This spec proposes yes. The OTP proves possession of exactly that value.
- **Residual risk to accept or mitigate:** a recycled number. The phone's new holder learns that an account exists
  for it. The password is still required, so this discloses existence but gives no access.

### 3.4 Password continuation

```
POST /api/v1/auth/sign_in/complete   {sign_in_token, password}   → 200 MeContext + session (as login)
                                                                 | 401 unauthenticated (same body as login)
                                                                 | 422 otp.grant_invalid
```

- **New grant:** `User.generates_token_for :sign_in, expires_in: 10.minutes`. It is bound to
  `[encrypted_password, active, phone_number]` (OTP §5.8, D17 grant life).
- **Single use.** A successful sign-in does not change `encrypted_password`, so the existing binding alone does not
  make this grant single-use. Record the grant as completed on the challenge row, or bind it to a value that changes
  at sign-in. Concurrent completes must not both succeed: the two-connection spec of OTP §17 covers this.
- **Wrong password:** the same 401 as `/auth/login`. It counts against the login rate limits. After the
  policy's attempt count (proposal: 5), the grant is spent and the answer is `otp.grant_invalid`.
- **Session:** the same handling as `/auth/login`, including CSRF rotation and the `MeContext` body, so the client
  treats both alike.
- `/api/v1/auth/login` and its payload stay unchanged (OTP §13). Password sign-in without a code keeps working until
  the owner decides otherwise.

## 4. Forgot password by code

Build OTP P4 as already designed. No new design is needed:

- endpoints `POST /api/v1/auth/password_recovery`, `/verify` (`reset_token`, or `activation_token` for D6), and
  `/complete`, plus `/auth/challenges/resend` (OTP §13);
- rules from OTP §9.2:
  - a pending account continues as activation (D6);
  - a password account needs a `legacy` or `verified` contact, otherwise it gets a decoy (D2);
  - every session ends after a reset;
  - after a reset the person goes back to sign-in, not signed in (D9);
- **Blocker:** TQ-11 (phonelib PR #51) must be resolved first.

Until then, 3asb shows "Forgot password?" as **not available yet** and says whom to ask. It sends nothing and does
not pretend to (FD-31).

## 5. Business creation

No workflow exists anywhere in Work Pulse today. This is a new product capability. It cannot be specified from the
frontend. The owner needs to decide:

- who may create a business: anyone with a verified phone, or approval or vetting first;
- what is created:
  - the business, including `phone_country` (D13), defaults and settings;
  - the owner user;
  - initial branches and roles;
- plan, billing and trial, if any;
- abuse controls: one business per verified phone per period, CAPTCHA, review;
- whether `sign_in/verify` returns a short-lived **phone proof** for the `get_started` case. With it, joining or
  creating does not send a second code to the same number. It would be a new purpose-scoped grant, and still one
  verification for one action (principle 2).

Joining an existing business already works through the invite link and admin approval (OTP §9.5). 3asb uses it today.

## 6. Limits, expiry, resend and enumeration protection

All values come from `Verification::Policy` and `config/otp.yml`. Changing any of them needs owner approval (D17).

| Control | Value | Source |
|---|---|---|
| Code | 6 digits; SMS and WhatsApp valid 5 min | D17 |
| Resend | cooldowns 60 s → 120 s → 300 s; at most 3 resends, channel switch included | D17, D8 |
| Attempts | 5 per challenge, across resends; then `otp.locked` | D17 |
| Challenge life | 30 min (`CHALLENGE_LIFETIME`); proof and grant 10 min | OTP §5.8 |
| Per IP + identifier | 5 starts per 15 min | `config/otp.yml` |
| Per IP | 120 start requests per hour | `ip_requests_per_hour` |
| CAPTCHA | over 30 distinct numbers per IP per hour, or 10 starts per number per hour; fails closed with 429 while no provider is set | `captcha.*`, D10, TQ-10 |
| Destination caps (silent) | 5 sends per hour, 10 per day per number | OTP §8 |
| Breaker | per-channel `daily_budget`, `failure_threshold`, `failure_cooldown_seconds` | OTP §8, TQ-9 |
| 429 responses | `Retry-After` and `otp.<reason>` | `OtpResponses` |

**Specific to sign-in:** codes now go to any allowed number, not only to stored contacts. That raises the exposure
to SMS pumping and toll fraud. Keep `allowed_countries` per channel as narrow as the business needs. Set
`daily_budget` before enabling the flow. Consider WhatsApp first, and do not raise the CAPTCHA thresholds for this
flow.

**Enumeration:** the start never looks up an account. Wrong-code answers are identical for every number. `next`
appears only after a verified code. The complete step's 401 is identical to login's. Add the parity request specs of
OTP §17 for `sign_in` (status, body, headers and visible limits for a number with and without an account).

## 7. Isolated E2E delivery (needs an owner decision)

3asb tests against an isolated Rails server on `127.0.0.1:3001` with `DB_NAME=work_pulse_3asb_e2e`. It never uses
port 3000, `work_pulse_development` or production. Today that server cannot deliver a code:

- `config/messaging.yml` turns the channels on in development, but never `live`. Every OTP start answers
  `otp.channel_unavailable`. The 3asb E2E suite checks for exactly that answer.
- `Messaging::Adapters::Fake` can be live only when `Rails.env.test?`. Its inbox (`inbox`, `last_to`) is held in
  memory inside that process, so a browser test in another process cannot read it.

**Proposal: an E2E inbox, off unless every guard holds.**

1. A `Messaging::Adapters::Fake` instance runs live only when **all** of these hold. Otherwise boot fails loudly:
   - an explicit `WORK_PULSE_E2E_INBOX=1`;
   - a database name ending in `_e2e`;
   - a server bound to loopback;
   - a non-production Rails environment.
2. A route that is mounted only under the same guards: `GET /__e2e/otp_inbox?to=<number>`, loopback requests only.
   It returns the last code the Fake adapter holds for a synthetic number. Codes stay in process memory. They are
   never written to the database, a log or a file. Puma runs a single process (no workers), so the route and the
   adapter share that memory.
3. The OTP job runs inline (or on the async adapter) in that server, so a code exists right after start.
4. Only synthetic numbers are allowed, for example an `allowed_countries` entry plus a test range the owner names.
5. Flows are enabled only on the synthetic business, with the existing task against the E2E database:
   `bin/rails "otp:flow[<business_id>,sign_in,on]"` and `bin/rails messaging:status` to check.

**Conflict to decide:** OTP principle 3 says a plaintext code is never "returned". The inbox route returns one, in
an isolated test setup only. The owner must approve that exception, or choose the alternative: run that server with
`RAILS_ENV=test` against the E2E database, where `Fake` is already live-capable. That alternative still needs the
loopback inbox route.

**Prerequisites the E2E database must already meet** (no migration is run from 3asb; any migration needs separate
owner approval):

- the OTP tables;
- `active_record_encryption` keys in that environment's credentials. Without them, the readiness checks keep OTP off.

## 8. Contract and documentation

- OpenAPI entries for every new endpoint, with:
  - typed bodies, so the CG-001 runtime checks can go;
  - every `otp.*` reason each endpoint can return (CG-010);
  - the accepted phone formats (CG-009).
- `next` documented as a closed enum. 3asb treats an unknown value as an error and never guesses.
- en and ar strings for every new message (OTP §13).

## 9. Acceptance criteria

- [ ] `sign_in` is a purpose of the existing engine, off by default, and enabled only with a live phone channel.
- [ ] Start sends a real code to any allowed number. Its response is identical with or without an account.
- [ ] Verify discloses `next` only after a successful server-side verification.
- [ ] Complete needs a valid, unexpired, single-use `sign_in_token` plus the password. Login is unchanged.
- [ ] Password recovery (P4) is built as OTP §9.2, after TQ-11.
- [ ] Business creation is specified, or documented as out of scope.
- [ ] The E2E inbox decision (§7) is taken. If approved, its guards are covered by specs.
- [ ] The OTP §17 test guards cover `sign_in`: parity, leakage, concurrency, grant reuse, throttles and OpenAPI drift.

## 10. What 3asb does meanwhile

- Sign-in stays phone or email, then password, enumeration-safe (FD-29, FD-30).
- "Forgot password?" opens a step that says code reset is not available yet and whom to ask. It sends nothing.
- Get Started lists joining (works), activation (works) and creating a business, which is marked "Not available yet".
- An OTP screen exists **as a UI prototype** at `/app/prototype/otp`, in development builds only. It is not
  connected: it sends nothing, checks nothing, and never says a phone is verified (FD-31).
- When the endpoints above exist and are documented, 3asb wires them through the pinned client in `packages/api`.
  It adds no logic of its own.
