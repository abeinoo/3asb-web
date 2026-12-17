# CG-009: Accepted phone formats are undocumented, and only Egyptian mobiles match across formats

| Field | Value |
|---|---|
| **Bug ID** | `CG-009` |
| **Class** | API contract gap |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review; confirmed at runtime for the Egyptian case, from code reading for the others |
| **Affected endpoint** | `POST /api/v1/auth/login` (`loginWithSession`), `POST /api/v1/auth/activation` (`startActivation`), `POST /api/v1/registration_requests` (`createRegistrationRequest`) |
| **Contract** | Work Pulse `c59055c0`, `docs/api/openapi.yaml` line 667 (`login: Email or phone number.`), lines 793–806 |
| **Found** | 2026-12-16, during the 3asb authentication redesign (phone-first sign-in) |

## Preconditions

A user whose `phone_number` is stored. Local development only, synthetic data (`work_pulse_3asb_e2e`).

## Steps to reproduce

1. As the synthetic owner, set a synthetic account's number in Egyptian national form with `PATCH /api/v1/employees/{id}`
   `{ "employee": { "phone_number": "01012340013" } }`.
2. `POST /api/v1/auth/login` with `{ "login": "+201012340013", "password": "<synthetic>" }`: **200**, signed in.
3. Reading `app/lib/phone_number.rb`: a number stored as, for example, `0551234567` (Saudi national form) and typed
   as `+966551234567` produces two different comparison keys, so the same request would answer **401**.

## Expected behavior

The contract should say which forms of a phone number each operation accepts and how they are matched, so that a
client can build a number field that works for every country it serves. Today it says only "Email or phone number"
(line 667) and, for activation, "Phone number or email".

## Actual behavior

- `PhoneNumber.comparison_key` (lines 46–58) converts Arabic-Indic and Persian digits, strips formatting, and turns
  a leading `00` into `+`. **Only** Egyptian mobiles (`01[0125]` + 8 digits) are treated as the same number in
  national, `20…` and `+20…` form.
- `User` stores the number as typed (`normalizes :phone_number`, `app/models/user.rb` lines 91–94): digits, with a
  `+` only if one was typed. Nothing converts it to an international form when it is saved.
- So for every other country, sign-in matches only if the user types the number in exactly the form the business
  stored, which the user cannot know.

## Evidence (sanitized)

```
login "+201012340013", stored "01012340013" → 200 (E2E: onboarding.spec.ts, "an owner gives a synthetic account a number…")
comparison_key("0551234567")     → "0551234567"
comparison_key("+966551234567")  → "+966551234567"   (different keys: no match)
```

## Ruling out the frontend

The runtime case used the browser and the vendored client unmodified; the request body was captured
(`["+201012340013"]`). The non-Egyptian case follows directly from the Rails code quoted above.

## Frontend impact

3asb's sign-in asks for a country code and a national number and sends `+<code><number without its leading 0>`
(`packages/core/src/phone.ts`, `composePhoneLogin`). That matches every Egyptian mobile whatever form it was stored
in, and any number stored in international form. A Gulf number stored in national form cannot sign in by phone;
the user must use their email. 3asb does not try other forms in turn: that would multiply login attempts against
the rate limit and guess at backend matching rules.

## Suggested backend investigation

Document the accepted forms in `openapi.yaml`. Consider storing numbers in E.164 using the business's
`phone_country` (Phonelib is already a dependency), or extending `comparison_key` beyond Egypt.

## Acceptance criteria

- [ ] The contract states the accepted phone formats for `login`, `identifier` and `phone_number`.
- [ ] A number stored in national form for any supported country matches its international form, or the contract
      says it does not.

## History

- 2026-12-16: opened as an API contract gap.
