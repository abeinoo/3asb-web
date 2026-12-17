# <ID>: <Title>

| Field | Value |
|---|---|
| **Bug ID** | `BB-NNN` or `CG-NNN` |
| **Class** | Confirmed backend bug / Suspected backend bug / API contract gap |
| **Severity** | Critical / High / Medium / Low (see README) |
| **Status** | Open, awaiting owner review / Transferred `<date>`, `<Work Pulse reference>` / Closed `<reason>` |
| **Affected endpoint** | `METHOD /api/v1/...` (`operationId`) |
| **Contract** | Work Pulse `<commit>`, `docs/api/openapi.yaml` lines `<n–m>` |
| **Found** | `<date>`, during `<3asb phase or screen>` |

## Preconditions

<Signed-in role, permissions and scopes, feature flags, the data that must exist. Local development only.>

## Steps to reproduce

1. <Smallest request, for example `curl` against local Rails, with headers but no real token or cookie value.>
2. <…>

## Expected behavior

<What the contract says, quoted with its line numbers.>

## Actual behavior

<What happens: status, envelope, fields. For a contract gap, what the contract fails to say.>

## Evidence (sanitized)

<Response bodies with identifiers replaced by placeholders, contract excerpts, the generated type. No
credentials, cookies, tokens, personal data or production data.>

## Ruling out the frontend

<How the frontend was excluded: a raw request without 3asb code, the vendored client unmodified, and so on.>

## Frontend impact

<What 3asb cannot build or must work around. Name the workaround and where it is marked in code.>

## Suggested backend investigation

<Where to look: controller, serializer, policy, or the OpenAPI entry. A suggestion, not a fix.>

## Acceptance criteria

- [ ] <A checkable condition, for example: the operation's 200 schema names every field the serializer emits.>
- [ ] <The 3asb workaround can be removed after the next client sync.>

## History

- `<date>`: opened as `<class>`.
