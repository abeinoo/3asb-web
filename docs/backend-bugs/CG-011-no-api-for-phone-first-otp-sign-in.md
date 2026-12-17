# CG-011: No API for phone-first sign-in with one-time-code verification and account resolution

| Field | Value |
|---|---|
| **Bug ID** | `CG-011` |
| **Class** | API contract gap (missing capability) |
| **Severity** | High (the requested flow cannot be built; no frontend workaround is acceptable) |
| **Status** | Open, High, confirmed by the owner 2026-12-16; waiting for Work Pulse |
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

A sign-in OTP purpose in the API, for example:
- `start {identifier, channel}` → always `202` OtpChallenge (real or decoy, as `AnonymousChallenge` does);
- `verify {challenge_token, otp_code}` → after server-side verification, a short-lived signed **sign-in grant** and
  a documented `next: "password" | "get_started"`, disclosed only after verification;
- `login` accepting that grant together with the password, so the verified phone is enforced, not assumed;
- documented rate limits, CAPTCHA threshold and `otp.*` reasons (see CG-010);
- separately: a password-recovery API, and whether business creation will exist.

## Backend requirements

The full proposal is in
[`docs/architecture/work-pulse-auth-backend-spec.md`](../architecture/work-pulse-auth-backend-spec.md). It covers a
`sign_in` purpose on the existing `Verification` engine, verify-then-resolve, the bound password step, password
recovery (P4), business creation, isolated E2E delivery, and the limits.

## Acceptance criteria

- [ ] The contract documents an OTP sign-in flow whose account answer is returned only after server-side verification.
- [ ] Password sign-in is bound to that verification server-side.
- [ ] Password recovery and business creation are either specified in the API or documented as out of scope.

## History

- 2026-12-16: opened as an API contract gap (missing capability).
- 2026-12-16: owner decision: keep High; do not build the flow until Work Pulse supports it (FD-31). Backend
  requirements written up in `work-pulse-auth-backend-spec.md`.
