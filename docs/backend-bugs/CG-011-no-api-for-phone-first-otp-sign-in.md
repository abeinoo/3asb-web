# CG-011: No API for phone-first sign-in with one-time-code verification and account resolution

| Field | Value |
|---|---|
| **Bug ID** | `CG-011` |
| **Class** | API contract gap (missing capability) |
| **Severity** | High (the requested flow cannot be built; no frontend workaround is acceptable) |
| **Status** | Open, High, confirmed by the owner 2026-12-16; was waiting for Work Pulse. Owner decisions 2026-12-21: sign-in by phone code only (no password), and CG-011-D1…D5 **APPROVED**. **2026-12-22: D1 and D2 superseded by "phone first, account after"** (last section). Both sides are merged: Work Pulse PRs #293–#297 and #299 (#299 merged 2026-12-22 as `d2864926`) and 3asb PR #12 (merged 2026-12-22 as `a92cc68`). Deployment and switching phone sign-in on are not recorded here; closing this gap is the owner's decision. *(Status updated 2026-12-24; was: neither is merged or deployed, and phone sign-in is off everywhere.)* |
| **Affected endpoint** | None exists. Nearest: `startActivation`/`verifyActivationCode`, `createRegistrationRequest`/`verifyRegistrationRequest`, `loginWithSession` |
| **Contract** | Work Pulse `c59055c0`, `docs/api/openapi.yaml` (auth and OTP paths), `config/routes.rb` lines 1–60 |
| **Found** | 2026-12-16, pre-implementation check for the requested 3asb phone → OTP → password / Get Started flow |

## The requested flow

1. Phone number and delivery channel → a one-time code is sent.
2. The code is verified **server-side**, proving phone ownership.
3. Only then does the server say whether the verified phone has an account: existing → password sign-in (still
   required); none → Get Started (create a business, or join one with admin approval).

## What Work Pulse has (read-only inspection)

| Need | Exists? | Evidence |
|---|---|---|
| Send an OTP to any phone for sign-in | **No** | OTP purposes are `account_activation`, `password_recovery`, `contact_verification`, `contact_change`, `registration` (`Verification::Challenge::PURPOSES`). None is a sign-in purpose. |
| Use activation for it | **No** | `ActivationFlow#start` sends a real code only to an *eligible* account (active, **no password yet**, flag on). An existing account with a password, and an unknown number, both get a **decoy** challenge (`AnonymousChallenge`): no code is delivered, so verification can never succeed for them. |
| Use registration for it | **No** | Requires a business `registration_token` up front. `verifyRegistrationRequest` consumes the proof and **creates a registration request** for admin review (`RegistrationSubmission#verify`), always answering `202 submitted`. Side effect, no account answer. |
| Resolve account status after verification | **No** | No API returns "verified phone → existing account / none". The only branching is the **web HTML** identifier step (`POST /users/sign_in/identifier`, SEC-SIGNIN-1), which answers **without** any OTP and is not part of the API. |
| Bind a verified phone to the password step | **No** | `loginWithSession` takes `{login, password}` only; there is no verification proof or grant it accepts. |
| Forgot password | **No** | `password_recovery` exists as an OTP purpose and a user token, but has no API route and no web route (`devise_for … skip: [:passwords]`). |
| Create a new business | **No** | No business-creation workflow anywhere; the web "New to Work Pulse" screen shows a Contact Us placeholder (SEC-SIGNIN-1). |
| Join an existing business | Yes | Registration API with an invite link, OTP, and admin approval (`registration_requests`). |
| Password sign-in | Yes | `loginWithSession`. |

Locally, no messaging channel is live (`otp.channel_unavailable` for SMS, WhatsApp and email), so even an existing
OTP flow cannot deliver codes in the E2E environment without a development delivery adapter.

## Why the frontend must not work around it

- Treating a client-side "code entered" state as verification would violate the requirement that phone ownership is
  proven and enforced server-side.
- Driving the activation or registration endpoints for sign-in would misuse their purposes: activation's decoys
  make it impossible, and registration creates requests that administrators must review.
- Calling the web HTML identifier step from the SPA would disclose account existence **before** verification,
  the opposite of this flow's requirement, and it is not part of the API contract.

## Frontend impact

The flow is not implemented. 3asb keeps the current enumeration-safe sign-in (phone → password, no account
disclosure; FD-29/FD-30) until Work Pulse provides the capability.

## Suggested backend investigation (for Work Pulse to decide)

> **Superseded 2026-12-21.** The owner approved phone sign-in by code only (see "Owner decision 2026-12-21" below).
> The grant, `next: "password"` and password-bound `login` in this list are rejected. The list is kept as written
> on 2026-12-16 for the record. The current proposal is in the spec, §3.

A sign-in OTP purpose in the API, for example:
- `start {identifier, channel}` → always `202` OtpChallenge (real or decoy, as `AnonymousChallenge` does);
- `verify {challenge_token, otp_code}` → after server-side verification, a short-lived signed **sign-in grant** and
  a documented `next: "password" | "get_started"`, disclosed only after verification;
- `login` accepting that grant together with the password, so the verified phone is enforced, not assumed;
- documented rate limits, CAPTCHA threshold and `otp.*` reasons (see CG-010);
- separately: a password-recovery API, and whether business creation will exist.

## Backend requirements

The full proposal is in
[`docs/architecture/work-pulse-auth-backend-spec.md`](../architecture/work-pulse-auth-backend-spec.md), revised
2026-12-21 to the owner decision below. It covers phone sign-in by code only on the existing `sign_in` purpose and
`Verification` engine (§3), with the old password step recorded as removed (§3.4). It also covers the methods at a
glance (§1.1), password recovery (P4), business creation, the limits, isolated E2E delivery (§7) and the security
considerations (§9).

## Re-check 2026-12-21 against Work Pulse `6f79bde6` (PR #292 merged): still missing

PR #292 added bilingual WhatsApp delivery, challenge status reads and expired-code parity. It did not add phone sign-in.

| Item | Finding at `6f79bde6` |
|---|---|
| `sign_in` purpose | Exists in `Verification::Challenge::PURPOSES` (migration `20261219100000`), but only `Identity::EmailSignIn` uses it, with `CHANNEL = "email"`. `Verification::Policy::PURPOSE_VALIDITY` defines `sign_in` validity for email only. |
| Routes | `/api/v1/auth/email_otp`, `…/resend`, `…/session` and `…/tokens` only. There is no phone start, resend, status or session endpoint. |
| Eligibility | `SignInEligibility.outcome` checks `contact_recoverable?("email")` only. `account_for_email` is the only lookup. |
| Switches | `config/authentication.yml` has `email_otp` and `password_login` only. |
| Scope | `otp_verification_architecture.md` §1 says "Login stays password-only". `authentication_modernization.md` supersedes that for **email only**. |
| E2E delivery | `Messaging::Adapters::Fake#live_capable?` is `Rails.env.test?`. A development-mode Rails, such as the E2E server on port 3001, therefore cannot deliver phone codes through fake adapters (spec §7). |

## Owner decision 2026-12-21: phone sign-in by one-time code only, with no password

**Status:** Approved by the owner on 2026-12-21. This records the decision only. Nothing is implemented, and
implementation still needs the owner's approval and the open decisions below.

> **Update, same day:** the five decisions this section calls open were approved by the owner on 2026-12-21. See
> "Final owner decisions 2026-12-21: CG-011-D1 to D5". The text of this section is kept as written.

**Decision.** Phone sign-in uses a one-time code only. No password is required.

| Applies to | What it means |
|---|---|
| 3asb Web UI | Phone number → one-time code → signed-in session. There is no password screen or password step. |
| Work Pulse authentication API | A correct code for a dedicated phone `sign_in` challenge signs the person in directly, with no password. |
| Future mobile API | It may use the same phone code sign-in contract and security rules, and return the matching token response. |

**This rejects the earlier proposal.** The proposal in
[`work-pulse-auth-backend-spec.md`](../architecture/work-pulse-auth-backend-spec.md) asked for the password after
the code (its 2026-12-16 §3.3 `next: "password"` with a `sign_in_token`, and §3.4
`POST /api/v1/auth/sign_in/complete`). That is rejected. Do not build a password step after the phone code. The spec
was revised on 2026-12-21: its §3 now describes sign-in by code only, and §3.4 records what was removed.

**Out of scope of this decision.** The existing password endpoints and clients stay: `POST /api/v1/auth/login`,
`POST /api/v1/auth/tokens`, the existing mobile app, and the `password_login` deprecation policy. This decision
neither removes nor breaks them. Once implementation is approved, the normal 3asb Web sign-in screen will use the
phone code only.

### Requirements set by the owner

- WhatsApp is the preferred channel when it is enabled.
- SMS fallback follows the backend configuration (`otp_channel_fallback.md`).
- Codes use a dedicated `sign_in` purpose. Codes issued for any other purpose are never accepted as sign-in.
- No session or access token is issued before the code is verified.
- Single use, expiry, attempt limits, resend limits and rate limits stay as they are.
- Account eligibility and contact trust rules stay as they are. An `unverified` phone number never gets access to an
  existing account.
- The protections against revealing which numbers have accounts stay in place.

The owner's rule excludes `unverified` numbers. The existing D2 rule (`User#contact_recoverable?`) admits `legacy` and
`verified` contacts. Whether a successful code upgrades `legacy` to `verified` is still open (decision 2 below).

### Security implications of sign-in by phone code alone

The spec's §9 has the full review. It separates existing approved rules, proposed mitigations and open decisions.

With a code alone, whoever receives the code on that number can sign in. The password is no longer a second barrier.
The risks below are written down so the owner can accept or reduce them. Each mitigation is a suggestion, not a
decision.

| Risk | What happens | Possible mitigations (not decided) |
|---|---|---|
| **SIM swap** | An attacker persuades the carrier to move the number to their SIM, receives the SMS code and signs in. WhatsApp re-registration on a new SIM has the same effect. | WhatsApp first does not remove the risk. Use `Verification`'s existing per-destination caps and rate limits. Consider telling the person on another channel (email) about a new sign-in. Consider a step-up check for sensitive actions. |
| **Recycled or reassigned numbers** | The carrier reissues a number an employee no longer uses. The new holder receives codes and signs in to the employee's account. Under the old proposal they only learned that an account existed. Now they get full access. | Keep phone numbers current when staff leave or change numbers. Deactivated accounts are already refused (`active_for_authentication?`). Consider making `verified` expire after a period, with re-verification. |
| **Shared or duplicate numbers** | Several accounts hold an equivalent number. A code cannot say which account is meant. | Never pick one account. Answer ambiguity as `account_unavailable`, as email does (decision 4). |
| **Account recovery** | The phone becomes the only sign-in factor for staff without email or Google. Losing the number means losing access, and taking the number means taking the account. | Recovery by an administrator (contact change, deactivation, session revocation) becomes the main path. Password recovery by code (P4) is not built (TQ-11). Decide whether a changed phone number ends existing sessions, as contact changes already cancel open challenges (D16). |
| **Session lifetime** | A session or token obtained through a taken-over number lasts as long as any other session. | Existing revocation (`DELETE /api/v1/auth/sessions…`, an administrator revoking API sessions) and deactivation still apply. |
| **Delivery cost and SMS pumping** | This depends on decision 1. Sending real codes to any number raises the exposure. | Narrow `allowed_countries`, `daily_budget`, CAPTCHA thresholds, per-destination caps (OTP §8). |

### Decisions still open

> **History. Superseded on 2026-12-21:** the owner approved all five decisions. The binding text is in "Final owner
> decisions 2026-12-21: CG-011-D1 to D5" below. Where it differs from a recommendation here, the final decision
> wins. Notably, D2 does **not** upgrade `legacy` to `verified`, and D5 rules out any code transport through an
> application endpoint. The discussion below is kept as written.

All five are **OPEN**. Each has a recommendation from the 3asb frontend review. **A recommendation is not a decision**
and must not be built until the owner approves it explicitly.

#### 1. Unknown or ineligible numbers: hiding which numbers have accounts versus delivery cost

- **Status:** OPEN.
- **Options:**
  - *Real send to any allowed number, with no account lookup* (as email sign-in does). The real delivery state
    (WhatsApp, SMS fallback) can be shown. Codes go to numbers that have no account, which costs money and exposes the
    service to SMS pumping.
  - *Decoy for unknown or ineligible numbers* (as activation does). The account is looked up at start. Only an eligible
    account's stored, trusted number gets a real code. Every other number gets a decoy challenge with the same generic
    answer.
- **Recommendation:** the decoy, with a generic answer that does not reveal whether an account exists.
- **Rationale:** it keeps account existence hidden, and it never sends a paid WhatsApp or SMS message to an arbitrary
  unknown number.
- **Trade-off:** a decoy is never delivered, so its real delivery state cannot be shown. To keep real and decoy
  challenges indistinguishable, phone `sign_in` would join `UNDISCLOSED_DELIVERY_PURPOSES`: no WhatsApp delivered or
  failed, no SMS fallback, no changing expiry in responses or status reads. The UI then says only that a code was
  sent if the number is registered. A lookup at start also needs care to keep timing the same.
- **Owner approval needed:** choose real send or decoy for phone `sign_in`. If decoy, accept that phone sign-in shows
  no delivery progress.

#### 2. Which phone trust states may sign in, and the `legacy` upgrade

- **Status:** OPEN. The owner already decided that `unverified` never signs in.
- **Recommendation:** allow `legacy` and `verified` phone contacts, never `unverified` (D2 parity, as D-A does for
  email). After a correct code, *consider* upgrading `legacy` to `verified`, but only once approved. Until then, do not
  change the trust state on sign-in.
- **Rationale:** `legacy` contacts are the ones existing staff already sign in with. Excluding them would lock out most
  current employees, many of whom have no email (AM D-D). D2 already treats `legacy` as trusted enough for recovery.
- **The distinction to weigh:** a correct code proves **current control** of the number at that moment. `verified`
  records that the number was proved to belong to that account. Activation, recovery and email sign-in already treat
  one proof as enough to upgrade. For phones, current control may belong to a new holder of a recycled number, so
  upgrading would turn a possible takeover into a permanent `verified` record.
- **Owner approval needed:** (a) confirm `legacy` and `verified` may sign in; (b) decide whether a correct code upgrades
  `legacy` to `verified`.

#### 3. Where the flow is switched on

- **Status:** OPEN.
- **Recommendation:** a global switch that is OFF by default, with optional per-business overrides.
- **What to define:**
  - *Default:* off everywhere. Deploying the code turns nothing on, as with `email_otp`.
  - *Business override:* a business can be turned on (or kept off) through the existing per-business OTP flow
    settings, and only with a live phone channel (OTP principle 7).
  - *A business with the flow off:* its numbers must get the same answer at start as unknown numbers. Otherwise the
    answer reveals the business, and therefore the account. Under the decoy option, that means a decoy.
  - *Interaction with decision 1:* a per-business switch can only be checked after an account lookup. Under the
    decoy option, the lookup already exists. Under real send, the business is known only after verification, so the
    switch could only refuse after a correct code (as the 2026-12-16 spec proposed).
- **Owner approval needed:** the default, whether per-business overrides exist, and what a turned-off business answers.

#### 4. Number normalization and duplicate numbers

- **Status:** OPEN.
- **Recommendation:** accept only complete E.164 numbers (for example `+2010…`) at start. Refuse a number shared by
  more than one eligible employee account, and never pick one of them.
- **Rationale:** without a business there is no `phone_country`, so a national-format number has no single meaning
  (`Identity::Destination.phone` returns nothing for it). The 3asb phone field already sends the country code. Picking
  an account from several would let one person sign in to another's account.
- **Not yet resolved (implementation details):** how stored numbers in national format are matched against E.164
  input (`PhoneNumber.equivalent?`, `find_by_phone_login`). What a duplicate answers (`account_unavailable` after a
  valid code, as email does, or a decoy at start). Which countries are accepted (`allowed_countries`). Whether
  uniqueness should be enforced in data later, which would need a migration and owner approval. Existing phone records
  are not changed.
- **Owner approval needed:** E.164-only input, and the duplicate answer.

#### 5. Fake delivery for isolated E2E tests

- **Status:** OPEN.
- **Recommendation:** run Rails in the `test` environment against the dedicated synthetic E2E database, with the
  existing fake WhatsApp and SMS adapters. Do not add a development-only fake sender unless a separate architectural
  review approves it.
- **Rationale:** `Messaging::Adapters::Fake` is already live only in `test`, by design. Keeping it so means no adapter
  can ever deliver in development or production by mistake.
- **Inspecting outcomes without code values:** the challenge status read (`delivery_state`, `delivery_channel`) where
  it is not masked; `messaging_deliveries` rows (channel, status, failure kind, fallback link; no code, destination
  digest only); `Fake.fail_next!` to force a WhatsApp failure and check the SMS fallback. Codes are never logged
  (OTP principle 3).
- **Still to choose:** how the browser test gets a valid code. Either a loopback-only inbox route, which returns a
  plaintext code and so needs an exception to OTP principle 3, or seeded challenges in the E2E database, which skip
  the delivery path. Details are in the spec, §7.
- **Owner approval needed:** the test-environment server, and one of the two ways to obtain codes.

## Final owner decisions 2026-12-21: CG-011-D1 to D5

**Owner approval date:** 2026-12-21. **Status:** all five **APPROVED**. These decisions are binding. They replace the
recommendations above, which are kept as history. Nothing is implemented. The spec
([`work-pulse-auth-backend-spec.md`](../architecture/work-pulse-auth-backend-spec.md) §3, §10) carries the same
decisions into the contract. FD-45 records the frontend consequences.

Together with the earlier decision of the same day, phone sign-in is: phone number → one-time code → signed in, with
**no password step before or after the code**.

### CG-011-D1: Unknown and ineligible phone numbers

- **Approved:** 2026-12-21. **Status:** APPROVED.
- **Behaviour:**
  - A number that is unknown, or whose account is not eligible, gets a **decoy challenge**.
  - The answer is generic. It does not reveal whether an account exists or whether it is eligible.
  - A decoy never sends a real WhatsApp or SMS message.
  - No delivery status is exposed for a decoy.
  - Timing and status must not create a side channel. Real and decoy challenges must therefore look the same from
    outside. That includes the start answer, the visible limits, resend answers, status reads (if any), and the
    answer to a wrong or expired code.
- **Consequence:** a real challenge cannot show its delivery progress either, or it could be told apart from a decoy.
  For phone `sign_in`, delivery progress (delivered, failed, SMS fallback) and a changing expiry are masked, as
  `Verification` already does for `UNDISCLOSED_DELIVERY_PURPOSES`. Expired and wrong codes are answered alike. The
  UI can only say that a code was sent if the number is registered.
- **Security rationale:** the start cannot be used to learn which numbers have accounts. No paid message goes to an
  arbitrary number, which removes the SMS-pumping incentive for unknown numbers.
- **Acceptance criteria:**
  - [ ] For an unknown number, a number with an ineligible account (inactive, pending activation, `unverified`
        phone, flow off, shared), and an eligible number, the start returns the same status, body shape, headers and
        visible limits.
  - [ ] No `messaging_deliveries` row and no adapter call exists for any decoy.
  - [ ] Status reads and resend answers for phone `sign_in` never show delivery state, delivery channel or a
        changed expiry, for real and decoy challenges alike.
  - [ ] A wrong, expired or locked code answers identically for real and decoy challenges.
  - [ ] Parity request specs (OTP §17) cover these cases. Response timing is measured and has no systematic
        difference that reveals an account.

### CG-011-D2: Legacy phone contacts

- **Approved:** 2026-12-21. **Status:** APPROVED.
- **Behaviour:**
  - `legacy` and `verified` phone contacts are eligible for phone sign-in.
  - `unverified` phone contacts are ineligible, and get the D1 decoy.
  - A successful sign-in does **not** promote `legacy` to `verified`. The trust state stays as it was.
  - Only a separately approved verification process may change it (today: activation, recovery or contact
    verification, through `ContactTrust.mark_verified!`).
- **Difference from email sign-in:** `EmailSignIn` marks the email `verified` after a correct code. Phone sign-in must
  not do the same.
- **Security rationale:**
  - A sign-in code proves who controls the number *now*. It does not prove the number has belonged to that person
    all along.
  - With a recycled or reassigned number, promoting it would turn a possible takeover into a permanent `verified`
    record.
  - Excluding `unverified` keeps the D2 / D-A rule: a contact an administrator typed but nobody has proved never
    gives access to an account.
- **Acceptance criteria:**
  - [ ] A `legacy` phone and a `verified` phone each sign in with a correct code.
  - [ ] An `unverified` phone gets a decoy at start, never receives a code, and cannot sign in.
  - [ ] After a successful sign-in with a `legacy` phone, `phone_number_status` is still `legacy` and
        `phone_number_verified_at` is unchanged.
  - [ ] After a successful sign-in with a `verified` phone, the trust columns are unchanged.

### CG-011-D3: Feature flags

- **Approved:** 2026-12-21. **Status:** APPROVED.
- **Behaviour:**
  - A global phone sign-in switch, **OFF by default**. Deploying the code turns nothing on.
  - Optional per-business overrides are supported.
  - A business where the flow is off gets exactly the externally observable behaviour of an unknown or ineligible
    number (the D1 decoy).
- **Precedence:** as the existing per-business OTP flows work (`Identity::Flags.switched_on?`):
  1. a business override, when set (on or off), replaces the global default for that business;
  2. without an override, the global default applies;
  3. in every case the flow is effective only while Active Record encryption is ready and a live phone channel
     exists (OTP principle 7).
  
  The names of the global key and of the override are **not specified** here. Work Pulse chooses them.
- **Security rationale:** off by default means nothing is exposed by a deploy. Answering a turned-off business like an
  unknown number stops the switch from revealing which business, and therefore which account, a number belongs to.
- **Acceptance criteria:**
  - [ ] With the global switch off and no override, no real code is sent for any number.
  - [ ] A business override `on` with the global switch `off` enables real codes for that business's eligible
        numbers only. A business override `off` with the global switch `on` disables them for that business only.
  - [ ] For a business with the flow off, the start, resend, status and verify answers are identical to an unknown
        number's.
  - [ ] Whether the endpoints answer at all never depends on the number typed.

### CG-011-D4: Phone normalization and shared numbers

- **Approved:** 2026-12-21. **Status:** APPROVED.
- **Behaviour:**
  - Only complete E.164 numbers (for example `+2010…`) are accepted.
  - A number held by more than one eligible employee account is refused. An account is never chosen arbitrarily.
  - The refusal is the generic D1 behaviour (a decoy). It does not reveal whether the number is unknown, shared or
    ineligible.
  - Existing phone records are not modified, and no uniqueness constraint is added by this decision.
- **Security rationale:**
  - Without a business there is no `phone_country`, so a national-format number has no single meaning.
  - Choosing one of several accounts could sign a person in to someone else's account.
  - Answering a shared number generically keeps D1's enumeration protection.
- **Acceptance criteria:**
  - [ ] A number without a leading `+` and country code is refused with the same validation answer for every
        input of that form, before any account lookup.
  - [ ] A number held by two eligible accounts gets a decoy. No real code is sent, and no session is created for
        either account.
  - [ ] Equivalent stored forms of the same number (`PhoneNumber.equivalent?`) count as the same number when
        detecting a shared number.
  - [ ] No phone record is written by the start or verify steps.

### CG-011-D5: E2E delivery

- **Approved:** 2026-12-21. **Status:** APPROVED.
- **Behaviour:**
  - E2E runs Rails in the **`test` environment** against a dedicated synthetic E2E database, with the existing fake
    WhatsApp and SMS adapters (`Messaging::Adapters::Fake`, live-capable only in `test`).
  - The test runner may read generated codes through a **test-only mechanism outside the application-facing API**.
  - Codes are never exposed through application endpoints (including a test route mounted in the application),
    browser responses or application logs.
  - No development-only fake sender is added without a separate architectural approval.
- **Security rationale:** fake adapters stay impossible outside `test`. With no application route able to return a
  code, a configuration mistake cannot expose codes in development or production. OTP principle 3 holds for the
  application.
- **Acceptance criteria:**
  - [ ] The E2E server runs with `RAILS_ENV=test` against the synthetic E2E database. A guard refuses any other
        database.
  - [ ] Codes are read by the test runner through a test-only mechanism that is not an application route and is
        not reachable from the browser.
  - [ ] No application endpoint, browser response or application log line contains a code. This is checked by
        scanning the E2E run's logs and captured responses for the issued codes.
  - [ ] WhatsApp failure → SMS fallback is exercised with `Fake.fail_next!` and checked through
        `messaging_deliveries`, not through the browser (D1 masks it there).
  - [ ] No adapter is live-capable outside `test`.

### Implementation details not specified by these decisions

Work Pulse decides these. The 3asb frontend does not assume any of them:

- endpoint paths, request and response field names, and configuration key names (spec §3.3);
- whether phone sign-in has a status read at all, given that D1 masks delivery progress;
- the exact answer when eligibility changes between the start and the code. The account must be re-checked and the
  proof's destination compared with the current contact at verify (OTP principle 5). Activation answers such a
  failure as `otp.invalid`;
- whether the person may choose SMS instead of WhatsApp at start;
- whether a phone `sign_in` code validity override is needed (today: WhatsApp 10 min, SMS 5 min);
- how the endpoints behave while the switch is off globally and for every business, as long as that never depends
  on the number typed;
- the test-only code retrieval mechanism of D5;
- how the timing parity of D1 is measured.

## Work Pulse documentation handoff

This 3asb session does not edit the Work Pulse repository (CLAUDE.md, FD-25). In a separate Work Pulse session, update:

| Work Pulse document | What to change |
|---|---|
| `docs/architecture/otp_verification_architecture.md` | §1 "Login stays password-only" (line 23): phone sign-in by one-time code is now approved (CG-011, 2026-12-21, D1–D5). Add phone `sign_in` beside the purposes, with the decoy, the D2 trust rule (no promotion), the D3 switch, E.164 only and the D5 test delivery. |
| `docs/architecture/otp_phase1_discovery_report.md` | Lines 26 and 424 ("Normal login stays password-only", "password-only login"): add a note that this is superseded for phone sign-in by CG-011, 2026-12-21. Keep the report otherwise as a historical record. |
| `docs/architecture/authentication_modernization.md` | §1 and the header ("Supersedes … 'Login stays password-only'"): phone code sign-in is a new method beside email and Google, with the differences from email (decoy instead of real send; no `legacy` promotion; per-business overrides). |

The old password-only rule is superseded **for phone sign-in only**. Unrelated password features stay unchanged:
`/api/v1/auth/login`, `/api/v1/auth/tokens`, the `password_login` deprecation policy, password confirmation of
sensitive actions, administrative password reset, activation and the planned password recovery.

## Acceptance criteria

- [ ] The contract documents a phone sign-in flow with a dedicated `sign_in` purpose. A verified code issues the
      existing cookie session (web) or API tokens (mobile) directly, with no password step (owner decision 2026-12-21).
- [ ] No session or token is issued before verification. Codes for other purposes are refused. Single use, expiry,
      attempt, resend and rate limits match `Verification::Policy`.
- [ ] `unverified` phone contacts never sign in. Responses do not reveal whether a number has an account.
- [x] Decisions 1–5 answered by the owner on 2026-12-21 (CG-011-D1…D5, APPROVED). Each has its own acceptance
      criteria above. The full testable list is in the spec, §10.
- [ ] The existing password endpoints and clients keep working.
- [ ] Password recovery and business creation are either specified in the API or documented as out of scope.

## History

- 2026-12-16: opened as an API contract gap (missing capability).
- 2026-12-16: owner decision: keep High; do not build the flow until Work Pulse supports it (FD-31). Backend
  requirements written up in `work-pulse-auth-backend-spec.md`.
- 2026-12-21: re-checked against Work Pulse `6f79bde6` (PR #292). Still missing. A code-only phone sign-in was
  requested; its six open decisions are listed above. Nothing was built in either repository.
- 2026-12-21: owner decision recorded: phone sign-in by one-time code only, with no password, for 3asb Web, the
  Work Pulse API and a future mobile API. The password-after-code proposal (spec §3.3 and §3.4) is rejected. The
  existing password endpoints and clients are unaffected. Security implications are documented. Decisions 1–5 are
  still open. This is documentation only, with no code or configuration changed.
- 2026-12-21: the spec was aligned to the owner decision: its §3 rewritten, and the password-after-code continuation
  recorded as removed. Recommendations, rationale and trade-offs added to decisions 1–5. All five stay OPEN. The
  2026-12-16 "Suggested backend investigation" is marked superseded. FD-44 records the decision in the frontend
  decision log. Documentation only.
- 2026-12-21: the owner approved CG-011-D1…D5. They are recorded as final decisions, with behaviour, rationale and
  acceptance criteria. The earlier recommendations are kept as history. D2 differs from the recommendation: there is
  no `legacy` → `verified` promotion. D5 settles code retrieval as a test-only mechanism outside the application API.
  A Work Pulse documentation handoff was added. Documentation only.
- 2026-12-24: status line updated to the merge state: Work Pulse PRs #293–#297 and #299 and 3asb PR #12 merged on 2026-12-22.
  The gap stays Open until the owner closes it; the acceptance criteria above are unchanged. Documentation only.

## Owner decision 2026-12-22: phone first, account after (supersedes CG-011-D1 and D2)

The owner approved a new flow on 2026-12-22. The sections above are kept as written; where they differ, this section
wins. Binding Work Pulse text: `docs/architecture/phone_otp_sign_in.md` §2.12 (rules, rationale, open decisions N1–N7)
and §5.1 (outcomes). Frontend: FD-47.

| | Before (D1, D2) | Now |
|---|---|---|
| Who receives a code | Only a number with exactly one eligible account; a decoy for every other number | Every complete E.164 number a channel may deliver to; a decoy only for an undeliverable number |
| Before a valid code | Generic answer, no delivery status | **Unchanged:** the same answer, limits and work for every number; no delivery status |
| After a valid code, no session | Always `otp.invalid` | The email sign-in outcome: `auth.no_account` (join a workspace via invite link; create a workspace **not available yet**), `auth.account_inactive`, `auth.account_pending_activation`, `auth.account_unavailable` (shared number, business off or inactive; reason not given) |
| `unverified` number | Ineligible, no promotion | Eligible; a successful sign-in makes it `verified` in the same transaction |
| `legacy` number | Eligible, stays `legacy` | Eligible; ~~unchanged~~ made `verified` on sign-in, as email does (final flow, point 6) |
| D3, D4, D5 | — | **Unchanged** (a business turned off and a shared number are told apart from success only after a valid code, never before) |

Phone ownership alone never creates an account, a business or a membership. Joining still needs the business's invite
link and the administrator's review.

### Final product flow (owner-approved, 2026-12-22, second message)

The owner finalized the flow above (Work Pulse `phone_otp_sign_in.md` §2.12.1). Any valid number can request a real
code; nothing before verification reveals an account or delivery status; after verification an eligible account is
signed in, and a number with no account sees **Create a Business** or **Join a Workspace**; phone ownership alone never
creates a business or a membership; a verified code makes a `legacy` or `unverified` contact `verified`; flags stay off
until activation is approved. D1 and D2 above remain recorded as **superseded**. Create a Business is shown as *not
available yet* until Work Pulse has a business-creation flow (open N5).
