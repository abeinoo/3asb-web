# CG-008: API messages follow the account's language; a client cannot ask for the language it shows

| Field | Value |
|---|---|
| **Bug ID** | `CG-008` |
| **Class** | API contract gap |
| **Severity** | Medium |
| **Status** | Open, awaiting owner review |
| **Affected endpoint** | Every operation that returns a localized `error.message` or `details[].message`. It matters most where the message is the only explanation: `business_rule_violation` and `conflict` |
| **Contract** | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`, `docs/api/conventions.md` §4 (lines 92–93); `openapi.yaml` `MeContext.session.locale` |
| **Found** | 2026-12-16, during Phase 3 discovery (Organization) |

## Preconditions

A signed-in user whose 3asb language differs from the account's language. For example, the account prefers
Arabic, and the user switched 3asb to English on this device. 3asb stores that choice only on the device
(FD-16).

## Steps to reproduce

From the contract and code at the pinned commit:

1. `conventions.md` §4: "Messages are localized (`api.errors.*` …) using the existing locale resolution
   (user → session → business → default)."
2. `ApplicationController#set_locale`, which `Api::V1::BaseController` inherits: `current_user.preferred_locale`,
   then `session[:locale]`, then `business.default_locale`. No request header or parameter is read; for
   example, `Accept-Language` is ignored.
3. The only way to change `session[:locale]` is the HTML route `PATCH /locale`, which is not in the API
   contract. Architecture §5.5 forbids 3asb from calling it.

## Expected behavior

3asb shows Arabic and English as equals (FD-09, CLAUDE.md). When the backend's message is the only
explanation of a refusal, for example "This location has history … Deactivate it instead.", the client needs
it in the language on screen. Either:
- a documented way to ask for a language per request (such as `Accept-Language`, or a `locale` parameter), or
- a machine-readable reason the client can translate (CG-005).

## Actual behavior

Messages arrive in the account's language. The client knows which one from `/me` `session.locale` (`en` or
`ar`), but cannot change it through the API.

## Evidence (sanitized)

```ruby
# app/controllers/application_controller.rb (pinned commit)
locale = if user_signed_in?
  current_user.preferred_locale.presence || session[:locale].presence ||
    current_user.business.default_locale.presence || I18n.default_locale
```

```yaml
# openapi.yaml, MeContext.session
locale: { type: string, enum: [en, ar] }
```

## Ruling out the frontend

This is a contract and code finding. 3asb sends no locale today and cannot, without an undocumented route.

## Frontend impact

- Where a documented code is enough, 3asb shows its own translated text and never the server's message. This
  covers `error.code` and validation `details[].code` such as `blank` and `taken`.
- Where only the server's message explains the refusal (`business_rule_violation`, lifecycle `conflict`),
  3asb shows the message with `lang` and `dir` taken from `/me` `session.locale`. Screen readers then
  pronounce it correctly, and Arabic text keeps its direction inside an English page. A user may still see a
  sentence in the other language. That is the visible symptom of this gap, and 3asb does not hide it.
- 3asb will not machine-translate or rewrite backend messages.

## Suggested backend investigation

- Honour `Accept-Language` (`ar` or `en`) on API requests, ahead of the user preference, and document it.
- Or add a documented API operation to set the session or user locale. The token realm will need the same
  for mobile.
- Either way, CG-005's machine-readable reasons would let clients translate the messages themselves.

## Acceptance criteria

- [ ] The contract documents how a client chooses the language of API messages.
- [ ] 3asb can show every refusal in the UI language without depending on the account's language.

## History

- 2026-12-16: opened as an API contract gap, from the conventions and code.
