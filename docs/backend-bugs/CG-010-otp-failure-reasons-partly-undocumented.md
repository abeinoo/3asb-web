# CG-010: One-time-code failure reasons are only partly in the contract

| Field | Value |
|---|---|
| **Bug ID** | `CG-010` |
| **Class** | API contract gap |
| **Severity** | Low |
| **Status** | Open, awaiting owner review; partly confirmed at runtime |
| **Affected endpoint** | Activation (`startActivation`, `resendActivationCode`, `verifyActivationCode`, `completeActivation`) and registration (`createRegistrationRequest`, `resendRegistrationCode`, `verifyRegistrationRequest`) |
| **Contract** | Work Pulse `c59055c0`, `docs/api/openapi.yaml` lines 641–645 (`OtpChallenge`), 724 onwards, 793–806 |
| **Found** | 2026-12-16, during the 3asb authentication redesign |

## Preconditions

None beyond a local Work Pulse on the synthetic database. No account is needed.

## Steps to reproduce

1. `POST /api/v1/auth/activation/verify` with a made-up `challenge_token` and any code (with a CSRF token):
   **422** `business_rule_violation`, `details: [{ "code": "otp.not_found" }]`.
2. `POST /api/v1/auth/activation` with `channel: "sms"` on a server with no live SMS channel: **422**,
   `otp.channel_unavailable` (documented).

## Expected behavior

The contract should list every `otp.<reason>` a client can receive, per operation, and say which leave the challenge
usable (try again or resend) and which end it (start again).

## Actual behavior

The contract names six reasons: `otp.invalid_destination`, `otp.invalid_channel`, `otp.channel_unavailable`,
`otp.captcha_required`, `otp.unavailable` and `otp.change_refused`. `Api::V1::Auth::OtpResponses` sends
`otp.<error>` for any outcome, and `config/locales/otp.en.yml` has messages for more: `invalid`, `expired`, `locked`,
`not_found`, `cooldown`, `resend_limit`, `rate_limited`, `grant_invalid`, `undeliverable`, and others. Which
operation can return which is not stated. `verifyActivationCode`'s `activation_token`, and the `OtpChallenge`
fields, are named in prose only (see CG-001).

## Evidence (sanitized)

```json
{ "success": false, "error": { "code": "business_rule_violation", "message": "This verification is no longer active. Please start again.", "details": [{ "code": "otp.not_found" }] }, "request_id": "<id>" }
```

## Ruling out the frontend

Raw requests through the Vite proxy, with the vendored client unmodified.

## Frontend impact

3asb translates the six documented reasons and, marked `CG-010` in `apps/web/src/auth/authErrors.ts`, the observed
`invalid`, `expired`, `locked`, `not_found`, `resend_limit` and `grant_invalid`. Any other reason falls back to the
error code's generic message. Whether a reason ends the challenge (`locked`, `not_found`, `resend_limit`,
`grant_invalid`) is inferred from the message text, not from the contract.

## Suggested backend investigation

Add an enum of `otp.*` detail codes to the OpenAPI file, per operation, with whether each is terminal.

## Acceptance criteria

- [ ] Every `otp.*` code an operation can return is listed in the contract.
- [ ] The 3asb list in `authErrors.ts` can be checked against the contract after the next client sync.

## History

- 2026-12-16: opened as an API contract gap.
