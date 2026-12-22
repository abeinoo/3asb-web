# Work Pulse: backend requirements for phone-first OTP sign-in

> **Update 2026-12-22 (owner): phone first, account after.** Every deliverable number receives a code, and the account is
> decided only after a valid code. That gives the account's phone session, or the email sign-in outcomes, with
> join / create workspace for a number without an account. `unverified` and `legacy` numbers sign in and become `verified`
> (final flow, owner 2026-12-22). This
> supersedes CG-011-D1 and D2 wherever this document follows them. See CG-011, last section, FD-47 and Work Pulse
> `phone_otp_sign_in.md` §2.12.


**Status:** Proposal from the 3asb frontend, for the Work Pulse owner to accept, change or reject. Nothing in it is
implemented. 3asb does not modify Work Pulse, its API contract or its database (FD-25, FD-26).
**Owner decision 2026-12-21:** phone sign-in is by one-time code only, with **no password step**. See CG-011, "Owner
decision 2026-12-21", and FD-44. §3 was rewritten to match. The earlier password-after-code proposal (old §3.3 `next:
"password"` with a `sign_in_token`, and old §3.4 `POST /api/v1/auth/sign_in/complete`) is **rejected** and removed;
§3.4 records what was removed. The five related decisions, CG-011-D1…D5, were approved by the owner the same day
(§3.2; full text in CG-011, "Final owner decisions"). Nothing is implemented.
**Tracks:** [CG-011](../backend-bugs/CG-011-no-api-for-phone-first-otp-sign-in.md) (High). Related: CG-001, CG-009, CG-010.
**Read against:** Work Pulse `c59055c0` originally. Revised 2026-12-21 against `6f79bde6` (PR #292). Citations:
`docs/architecture/otp_verification_architecture.md` ("OTP §n"), `docs/architecture/otp_decision_register.md`
("D-n", "TQ-n"), `docs/architecture/authentication_modernization.md` ("AM §n", "D-A"…"D-E").
**Date:** 2026-12-16. Revised 2026-12-21.

## 1. What 3asb needs

The flow the owner approved on 2026-12-21, in order:

1. The person enters a mobile number.
2. Work Pulse sends a code to that number. WhatsApp is preferred when it is enabled. SMS fallback follows the backend
   configuration (`otp_channel_fallback.md`). Whether the person may also choose SMS themselves is not decided.
3. Work Pulse verifies the code **on the server**, for a dedicated `sign_in` purpose.
4. If the code is correct and the account is eligible, the person is **signed in directly**: the existing cookie
   session on the web, or API tokens for a mobile client. There is no password step.
5. "Forgot password" works by code, for the password sign-in that remains (§4).
6. "Create a new business" exists (§5).

Steps 1 to 4 and 6 have no API today. Step 5 is designed but not built (OTP P4, blocked by TQ-11). See CG-011.

### 1.1 Sign-in methods at a glance

| Method | State in Work Pulse at `6f79bde6` | Endpoints | Result | 3asb |
|---|---|---|---|---|
| **Email one-time code** | Built. Owner-approved 2026-12-19 (AM). Off by default (`config/authentication.yml` `email_otp`). Code alone signs in. | `POST /api/v1/auth/email_otp`, `…/resend`, `…/session`, `…/tokens` | Cookie session or API tokens | Used (FD-36) |
| **Phone one-time code** (this spec) | **Not built.** Approved 2026-12-21 (CG-011): code only, no password, D1–D5. Paths and fields pending (§3.3). | None yet. Paths pending (§3.3) | Cookie session or API tokens, as email | Not built. FD-31 holds until Work Pulse supports it |
| **Password** | Built. **Deprecated** (AM §3) and kept on (`password_login: true`, D-D). No Sunset date. | `POST /api/v1/auth/login` (cookie), `POST /api/v1/auth/tokens` (API tokens) | Cookie session or API tokens | Phone or email, then password (FD-37) |
| **Google** | Built. Off until `config/google_sign_in.yml` enables it. | `POST /api/v1/auth/google/nonce`, `…/session`, `…/tokens` | Cookie session or API tokens | Used (FD-34, FD-38) |
| **Mobile token authentication** | Built (PR #223), behind `ApiTokens.enabled?`. Token issuing is shared (`ApiTokens::Issuer`, `Auth::TokenResponse`). | `/auth/tokens`, `/auth/tokens/refresh`, `/auth/email_otp/tokens`, `/auth/google/tokens` | Access and refresh tokens | No 3asb mobile client yet (a future project) |

The phone decision does not change the password, email or Google rows. The password endpoints, their deprecation
policy and existing clients (including the existing mobile app) stay as they are (CG-011, "Out of scope of this
decision").

## 2. Constraint: reuse the existing OTP architecture

Work Pulse already has the `sign_in` purpose. It was added for email by migration `20261219100000`, and
`Identity::EmailSignIn` is its only user. This spec adds phone sign-in on the same engine. It adds no second OTP system
and no second session or token system. Everything below reuses:

| Concern | Existing component |
|---|---|
| Challenges, codes, attempts, expiry | `Verification` engine, `Verification::Challenge`, `Verification::Codes` |
| Policy values (D17) | `Verification::Policy` |
| Closest existing sign-in flow | `Identity::EmailSignIn` and `Api::V1::Auth::EmailOtpsController` (start, resend, session, tokens) |
| Sign-in outcomes after a valid code | `Identity::SignInEligibility` and `Auth::AccountOutcomes` (`auth.<outcome>`). Today it checks the **email** contact's trust only |
| Anonymous starts, decoys and supersede | `OrganizationAccess::Identity::AnonymousChallenge` (`supersede_key` from the lookup key) |
| Signed challenge tokens | `OrganizationAccess::Identity::ChallengeToken` (purpose-scoped, 30 min) |
| Account lookup | `OrganizationAccess::Identity::AccountLookup` (`find_by_phone_login`; ambiguous = not found) |
| Contact trust (D2) | `User#contact_recoverable?`, `Identity::ContactTrust.mark_verified!` (the only writer of `verified`) |
| Sweep guard, CAPTCHA | `SignInResolution` (30 distinct identifiers per IP per hour), `Identity::Captcha`, `config/otp.yml` |
| Flags | `config/authentication.yml` (global sign-in methods), `Identity::Flags`, `config/otp.yml` `flows.*`, `Business#settings["otp_flows"]` |
| Delivery, fallback, caps, breaker | `Messaging`, `Verification::DeliverCodeJob`, `messaging_deliveries`, `messaging_channel_states` |
| Status reads | `Verification.status` (PR #292). Masked for `UNDISCLOSED_DELIVERY_PURPOSES` |
| Cookie session | Devise `sign_in(…, event: :authentication)` and CSRF rotation, exactly as `/auth/login` |
| API tokens | `ApiTokens::Issuer` and `Auth::TokenResponse` |
| Error reasons | `Api::V1::Auth::OtpResponses` (`otp.<reason>` in `details[].code`) |
| Resend | Per flow (for example `POST /api/v1/auth/email_otp/resend`). There is no shared resend route |

All seven principles in OTP §2 apply unchanged. §7 names the one place where E2E testing needs an owner decision
against one of them.

## 3. Sign-in by phone code

### 3.1 Approved by the owner (2026-12-21, CG-011)

- Phone number → one-time code → signed in. There is **no password step** and no password screen.
- A dedicated `sign_in` purpose. Codes issued for any other purpose (activation, recovery, contact verification,
  contact change, registration) are never accepted as sign-in.
- No session or token before a successful verification.
- Single use, expiry, attempt limits, resend limits and rate limits stay as `Verification::Policy` and the controllers
  define them (§6).
- Account eligibility and contact trust rules stay as they are. An `unverified` phone number never gets access to an
  existing account.
- Responses do not reveal whether a number has an account.
- WhatsApp is preferred when enabled. SMS fallback follows the backend configuration.
- The same contract and rules may serve a future mobile API, with the matching token response.
- The password endpoints and existing clients stay. This decision neither removes nor breaks them.

### 3.2 Approved owner decisions CG-011-D1…D5 (2026-12-21)

All five are **APPROVED**. The binding text, rationale and acceptance criteria are in CG-011, "Final owner decisions
2026-12-21". In short:

| ID | Decision |
|---|---|
| **D1** | Unknown and ineligible numbers get a **decoy** challenge and a generic answer. A decoy never sends a WhatsApp or SMS message and exposes no delivery status. Timing and status must not tell real from decoy. A real phone `sign_in` challenge therefore exposes no delivery progress or changing expiry either (masked as `UNDISCLOSED_DELIVERY_PURPOSES`). |
| **D2** | `legacy` and `verified` phone contacts are eligible. `unverified` is not. A successful sign-in does **not** promote `legacy` to `verified`; the trust state is left as it was. |
| **D3** | A global switch, OFF by default, with optional per-business overrides. Precedence as the existing OTP flows (`Identity::Flags.switched_on?`): an override, when set, replaces the global default for that business; a live phone channel and encryption readiness are always required. A business with the flow off behaves exactly like an unknown number. Key names are not specified. |
| **D4** | Complete E.164 numbers only. A number held by more than one eligible account is refused with the generic D1 answer, and an account is never chosen arbitrarily. Phone records are not modified. |
| **D5** | E2E runs Rails with `RAILS_ENV=test` against the synthetic E2E database, with the fake WhatsApp and SMS adapters. The test runner reads codes through a test-only mechanism outside the application API. Codes never appear in application endpoints, browser responses or application logs. No development-only fake sender. |

Eligibility for a real code is: an active account (`active_for_authentication?`), not pending activation, a
`legacy` or `verified` phone (D2), the flow on for its business (D3), and a number no other eligible account holds
(D4). Every other number gets the D1 decoy.

### 3.3 Proposed contract shape (pending Work Pulse)

Phone sign-in should mirror the existing email sign-in contract (AM §4, §7) as closely as the decisions allow. The
paths, field names and the OpenAPI entries are Work Pulse's to define. This spec names **no** new path or field.

| Step | Proposed behaviour | Pending |
|---|---|---|
| **Start** | Complete E.164 number (D4) → `202` with the standard OTP challenge handle, identical for every number (D1). The account is looked up. An eligible account's stored, trusted number gets a real code (WhatsApp preferred, SMS fallback per configuration). Every other number gets a decoy, which is never delivered. The CAPTCHA thresholds and rate limits of §6 apply. | Paths and fields. Whether the person may choose SMS. |
| **Resend** | Challenge token → `202` with a fresh code, under the existing cooldowns. The previous code stops working at once (D8). Real and decoy challenges answer alike. | Path. |
| **Status read** | If it exists, it shows no delivery state, delivery channel or changing expiry (D1). | Whether phone sign-in has one at all. |
| **Verify and sign in (web)** | Challenge token and code → in one transaction: `Verification.verify` under the policy, `consume!` (single use, even when no sign-in follows), lock the account, re-check eligibility, and compare the proof's destination with the account's current phone (OTP principle 5). Only then issue the cookie session as `/auth/login` does (Devise `sign_in`, CSRF rotation, the same `user` payload), with the browser login-CSRF check of `/auth/email_otp/session`. The phone trust state is not changed (D2). | Path. The answer when the re-check fails between start and verify (activation answers `otp.invalid`). |
| **Verify and issue tokens (mobile)** | As above, but issues API tokens through `ApiTokens::Issuer` and `Auth::TokenResponse`, behind `ApiTokens.enabled?`. | Path. |
| **Outcomes** | Under D1, only eligible accounts receive real codes, so the `auth.<outcome>` refusals of email sign-in should not occur after a valid phone code, except through the re-check above. A pending (passwordless) account is ineligible and gets a decoy. Activation remains its way in. | How a pending account is pointed to activation without revealing it (today the activation page is separate). |

Wrong, expired, locked and unknown challenges answer with the same `otp.*` reasons for every number.

### 3.4 Removed: password after the code (rejected 2026-12-21)

The 2026-12-16 version of this spec proposed:

- `POST /api/v1/auth/sign_in/verify` returning `next: "password" | "set_password" | "get_started"`, and for an account
  with a password a new `sign_in_token` grant;
- `POST /api/v1/auth/sign_in/complete {sign_in_token, password}`, which would have issued the session only after the
  password.

The owner rejected this flow on 2026-12-21: no password step after a phone code. Do not build `next: "password"`, a
`sign_in_token` or `sign_in/complete`. The two open points of that version are now settled: a business with the flow
off answers like an unknown number (D3), and there is no `verified` upgrade (D2). Its residual-risk note on recycled numbers no longer holds: with a code
alone, the new holder of a recycled number gets access, not only the knowledge that an account exists (§9).

Password login itself is unaffected: `/api/v1/auth/login`, `/api/v1/auth/tokens` and their payloads stay as they are
(AM §3, D-D).

## 4. Forgot password by code

Build OTP P4 as already designed. No new design is needed:

- endpoints `POST /api/v1/auth/password_recovery`, `/verify` (`reset_token`, or `activation_token` for D6), and
  `/complete`, plus a resend endpoint for that flow (OTP §13);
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
- how a person with **no** account proves their phone for joining or creating. Under CG-011-D1, phone sign-in sends
  no code to an unknown number, so it cannot provide that proof. Joining or creating needs its own verification
  (for example registration's), still one verification for one action (principle 2).

Joining an existing business already works through the invite link and admin approval (OTP §9.5). 3asb uses it today.

## 6. Limits, expiry, resend and enumeration protection

All values come from `Verification::Policy` and `config/otp.yml`. Changing any of them needs owner approval (D17).

| Control | Value | Source |
|---|---|---|
| Code | 6 digits. WhatsApp valid 10 min (owner, 2026-12-21; equals the Meta template's printed expiry). SMS 5 min. Email sign-in 5 min (`PURPOSE_VALIDITY`). A phone `sign_in` override is not decided. | `Verification::Policy`, D17 |
| Resend | cooldowns 60 s → 120 s → 300 s; at most 3 resends, channel switch included | D17, D8, AM D-C |
| Attempts | 5 per challenge, across resends; then `otp.locked` | D17 |
| Challenge life | 30 min (`CHALLENGE_LIFETIME`); proof 10 min | OTP §5.8 |
| Per IP + identifier | 5 starts per 15 min | `config/otp.yml`; email sign-in's controller limits as the model |
| Per IP | 120 start requests per hour | `ip_requests_per_hour` |
| Steps per IP | email sign-in: 30 resend / verify requests per 15 min | `EmailOtpsController` |
| CAPTCHA | over 30 distinct numbers per IP per hour, or 10 starts per number per hour; fails closed with 429 while no provider is set | `captcha.*`, D10, TQ-10 |
| Destination caps (silent) | 5 sends per hour, 10 per day per number, all purposes and channels together | `Verification::Policy`, OTP §8 |
| Breaker | per-channel `daily_budget`, `failure_threshold`, `failure_cooldown_seconds` | OTP §8, TQ-9 |
| Countries | `allowed_countries` per phone channel; SMS and WhatsApp must list the same set | `config/messaging.yml` |
| 429 responses | `Retry-After` and `otp.<reason>` | `OtpResponses` |

**Delivery cost (D1):** real codes go only to eligible accounts' trusted numbers. Unknown, ineligible, shared and
turned-off numbers get decoys, which send nothing. Keep `allowed_countries` as narrow as the businesses need, set
`daily_budget` before enabling the flow, and do not raise the CAPTCHA thresholds for it.

**Enumeration (D1, D3, D4):** the start answers identically for every well-formed E.164 number: status, body, headers,
visible limits and timing. Real and decoy challenges answer resend, status and wrong, expired or locked codes alike.
Delivery progress is masked for phone `sign_in`. Malformed (non-E.164) input gets one validation answer before any
lookup. Add the parity request specs of OTP §17 for phone `sign_in`.

## 7. Isolated E2E delivery (CG-011-D5, approved)

3asb tests against an isolated Rails server on `127.0.0.1:3001` with `DB_NAME=work_pulse_3asb_e2e`. It never uses
port 3000, `work_pulse_development` or production. Today that server runs in development and cannot deliver a code:
no channel is `live` in development, and `Messaging::Adapters::Fake#live_capable?` is `Rails.env.test?`.

**Approved (D5, 2026-12-21):**

- For phone sign-in E2E, the server runs with **`RAILS_ENV=test`** against the dedicated synthetic E2E database, with
  the fake WhatsApp and SMS adapters. A guard refuses any other database.
- The test runner may read generated codes through a **test-only mechanism outside the application-facing API**.
  Codes never appear in application endpoints (a test route mounted in the application included), browser
  responses or application logs. The mechanism itself is **not specified**: Work Pulse designs it.
- No development-only fake sender (an adapter live outside `test`) is added without a separate architectural
  approval. The 2026-12-16 proposal of an in-application `/__e2e/otp_inbox` route is therefore withdrawn.

**Checking delivery outcomes without code values** (D1 masks them in the browser):

- `messaging_deliveries` rows in the E2E database: `channel`, `status` (`sent`, `failed`, `skipped`), `failure_kind`,
  `fallback_of_id` and `fallback_reason`, keyed by `destination_digest`. No code, no plaintext destination. A decoy has
  no row;
- `Messaging::Adapters::Fake.fail_next!` (test hook) makes the next WhatsApp delivery fail, to exercise the
  automatic SMS fallback on the same challenge.

Codes are never logged (OTP principle 3). An E2E run scans its logs and captured responses for the issued codes and
fails if one appears.

**Prerequisites the E2E database must already meet** (no migration is run from 3asb; any migration needs separate
owner approval):

- the OTP tables and the `sign_in` purpose constraint (`20261219100000`);
- `active_record_encryption` keys for the `test` environment. Without them, the readiness checks keep OTP off;
- synthetic users covering the D1–D4 cases: `legacy`, `verified` and `unverified` phones, an inactive and a pending
  account, a shared number, and a business with the flow off.

## 8. Contract and documentation

- OpenAPI entries for every new endpoint, with:
  - typed bodies, so the CG-001 runtime checks can go;
  - every `otp.*` and `auth.*` reason each endpoint can return (CG-010, CG-012);
  - the accepted phone format: complete E.164 only (CG-009, CG-011-D4).
- Account outcomes documented as a closed enum. 3asb treats an unknown value as an error and never guesses.
- en and ar strings for every new message (OTP §13).

## 9. Security considerations

Each row separates what is **already approved and built**, what is **proposed** (not decided), and the **owner
decision of 2026-12-21** that applies (CG-011-D1…D5, approved, not built).

| Topic | Existing approved rules (built) | Proposed mitigations (not decided) | Owner decision (approved, not built) |
|---|---|---|---|
| **SIM swap** | Codes are bound to the challenge and purpose by HMAC, single use, 5 attempts. Deactivation cancels open challenges (D16). | Notify the person on another channel (such as email) after a new sign-in. A step-up check for sensitive actions. | Code-only sign-in accepted with this risk (2026-12-21). |
| **Recycled or reassigned numbers** | Deactivated accounts are refused (`active_for_authentication?`). `unverified` phones never sign in (owner, 2026-12-21). A changed contact is reset to `unverified` and cancels open challenges. | Keep staff phone numbers current when people leave or change numbers. Let `verified` expire after a period and re-verify. | D2: no promotion of `legacy` on sign-in. D1: deactivated or ineligible accounts get decoys. |
| **Shared phone numbers** | `AccountLookup` treats an ambiguous phone as not found and never picks one account. Email sign-in answers ambiguity as `account_unavailable`. | — | D4: refused with the generic D1 decoy, never an arbitrary account. |
| **Session lifetime and revocation** | Sessions come only from Devise `sign_in` or `ApiTokens::Issuer`. Logout (`DELETE /api/v1/auth/logout`), token-session revocation (`/api/v1/auth/sessions…`, `/auth/tokens/current`), administrator revocation of API sessions. A password reset ends every cookie session. | Decide whether a phone number change ends existing sessions. | — |
| **Code brute force** | 6 digits, 5 attempts per challenge across resends, then `otp.locked`. At most 3 resends. Step rate limits per IP. Constant-time comparison. | — | — |
| **WhatsApp and SMS pumping** | `allowed_countries` (SMS and WhatsApp lists must match), `daily_budget` breaker, silent caps of 5 per hour and 10 per day per number, CAPTCHA thresholds that fail closed, IP ceilings. | Narrow countries, set the budget before enabling, WhatsApp first. | D1: no sends to unknown or ineligible numbers. |
| **Unknown-number answers** | Identical answers for every number at start. Decoys behave like real challenges for visible limits. Delivery progress is masked for decoy-capable purposes. | Measure response timing for parity. | D1, D3, D4: one generic behaviour for unknown, ineligible, shared and turned-off numbers. |
| **Account recovery** | Password recovery by code (P4) is designed but not built (TQ-11). Administrator recovery exists: contact change, deactivation, session revocation, password reset. | Make administrator contact change the documented path for a lost number. | — |
| **Contact trust transitions** | `ContactTrust.mark_verified!` is the only writer of `verified`, after a code on that exact value, under the user row lock. Any contact change resets the state to `unverified`. D2 and D-A: only `legacy` or `verified` contacts give access. | — | D2: `legacy` and `verified` eligible, `unverified` not. Sign-in never changes the trust state. |

## 10. Acceptance criteria

The flow and its compatibility:

- [ ] Phone number → one-time code → signed in. There is no password step before or after the code: no
      `next: "password"`, no `sign_in_token`, no `sign_in/complete`.
- [ ] Phone sign-in uses the existing `sign_in` purpose. A code issued for any other purpose is refused, and a phone
      `sign_in` code is refused by every other flow.
- [ ] No session or token exists before a valid code. A valid code issues the existing cookie session (web), with
      CSRF rotation as `/auth/login`. A future mobile client gets API tokens through `ApiTokens::Issuer`, only when
      API tokens are enabled.
- [ ] Single use, expiry (WhatsApp 10 min, SMS 5 min), 5 attempts, resend cooldowns 60 / 120 / 300 s, at most 3
      resends, per-destination caps and rate limits match `Verification::Policy` and §6.
- [ ] WhatsApp is used first when it is available. SMS fallback follows `otp_channel_fallback.md`.
- [ ] `/api/v1/auth/login`, `/api/v1/auth/tokens`, the `password_login` deprecation policy, email sign-in and Google
      sign-in are unchanged, and their existing specs pass.

CG-011-D1 to D5 (details in CG-011):

- [ ] **Unknown number decoy:** an unknown number gets a `202` identical to an eligible number's. No adapter call
      and no `messaging_deliveries` row exist for it.
- [ ] **No delivery for decoys:** no decoy (unknown, ineligible, shared, turned-off) is ever delivered, on any
      channel, including after resends.
- [ ] **Generic answers and no enumeration:** start, resend, status and wrong, expired or locked code answers are
      identical in status, body shape, headers and visible limits for unknown, ineligible, shared, turned-off and
      eligible numbers. No delivery state or changing expiry is exposed. Timing shows no systematic difference.
- [ ] **E.164 validation:** input that is not a complete E.164 number gets one validation answer before any lookup.
      Equivalent stored forms are matched.
- [ ] **Shared number rejection:** a number held by two eligible accounts gets a decoy. Neither account can be
      signed in with it.
- [ ] **Eligibility by trust state:** `legacy` and `verified` phones sign in. An `unverified` phone gets a decoy and
      cannot sign in.
- [ ] **Legacy unchanged:** after a successful sign-in with a `legacy` phone, `phone_number_status` is still
      `legacy` and `phone_number_verified_at` is unchanged.
- [ ] **Global OFF:** with the global switch off and no override, no real code is sent for any number.
- [ ] **Per-business override:** an override `on` enables only that business's eligible numbers when the global
      switch is off. An override `off` disables only that business when it is on. A turned-off business answers
      like an unknown number.
- [ ] **Test-only code retrieval:** the E2E runner reads codes only through a test-only mechanism that is not an
      application route and not reachable from the browser. The server runs with `RAILS_ENV=test` against the
      synthetic E2E database.
- [ ] **No codes in logs:** no application log line, application endpoint or browser response contains an issued
      code. The E2E run checks this.
- [ ] The OTP §17 test guards cover phone `sign_in`: parity, leakage, concurrency (two verifies of one code, only one
      session), single use, cross-purpose refusal, throttles and OpenAPI drift.

Other items of this spec:

- [ ] Password recovery (P4) is built as OTP §9.2, after TQ-11.
- [ ] Business creation is specified, or documented as out of scope.

## 11. What 3asb does meanwhile

- The sign-in screen opens on the mobile number, which continues to the password (FD-37). Email code (FD-36) and
  Google (FD-38) are the alternatives. All of it is enumeration-safe (FD-29, FD-30).
- Phone code sign-in is not built until Work Pulse supports it (FD-31). Once it is, the phone path replaces the
  password step on the normal sign-in screen (FD-44). The password API stays for other clients.
- "Forgot password?" opens a step that says code reset is not available yet and whom to ask. It sends nothing.
- Get Started lists joining (works), activation (works) and creating a business, which is marked "Not available yet".
- An OTP screen exists **as a UI prototype** at `/prototype/otp`, in development builds only. It is not connected: it
  sends nothing, checks nothing, and never says a phone is verified (FD-31).
- When the endpoints exist and are documented, 3asb wires them through the pinned client in `packages/api`. It adds
  no logic of its own.

## 12. Work Pulse documentation handoff

3asb does not edit Work Pulse (FD-25). A separate Work Pulse session updates
`docs/architecture/otp_verification_architecture.md` (§1, "Login stays password-only"),
`docs/architecture/otp_phase1_discovery_report.md` (lines 26 and 424) and
`docs/architecture/authentication_modernization.md` (header and §1). The old password-only rule is superseded **for
phone sign-in only** by CG-011 (2026-12-21, D1–D5). Unrelated password features are unchanged. Details are in CG-011,
"Work Pulse documentation handoff".

## 13. History

- 2026-12-16: written as a proposal: phone code, then password (FD-31, CG-011).
- 2026-12-21: revised after the owner approved phone sign-in by code only (CG-011, FD-44). §3 rewritten; the
  password-after-code continuation removed (§3.4). §1.1 (methods at a glance) and §9 (security) added. §2, §6 and §7
  updated to Work Pulse `6f79bde6`. Five decisions remain open.
- 2026-12-21: CG-011-D1…D5 approved by the owner and recorded (§3.2). §3.3, §5, §6, §7, §9 and §10 aligned to them.
  The in-application E2E inbox route was withdrawn (D5). The Work Pulse handoff (§12) was added. Documentation only.
