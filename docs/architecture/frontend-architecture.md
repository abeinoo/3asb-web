# 3asb frontend architecture: React Web and React Native

| | |
|---|---|
| **Status** | **Direction approved by the owner (2026-12-15)**, subject to the decisions in §11. Each decision's own status (Approved, Proposed, Blocked, Deferred) is in the decision log. Nothing is implemented or installed. |
| **Updated** | 2026-12-15: owner decisions on Q2–Q13; Q1 and Q11 investigations (§11.2, §11.3) |
| **Date** | 2026-12-15 |
| **Backend inspected** | Work Pulse `main` @ `c59055c0` (read only) |
| **Decisions** | Each choice has an entry in [`frontend-decision-log.md`](frontend-decision-log.md) (`FD-xx`). |
| **Rules** | [`CLAUDE.md`](../../CLAUDE.md): brand docs are the source of truth; Arabic and English are equal; no backend, API or database changes. |

Facts about Work Pulse cite the file they come from. Everything else is a recommendation.

---

## 1. Summary

- **What exists already decides most of the architecture.** Work Pulse has an accepted ADR for exactly these
  two clients (`docs/adr_api_contract_and_clients.md`), an OpenAPI 3.1 contract with 132 operations, and a
  **generated TypeScript client** (`clients/api-client`, `openapi-fetch` 0.17.0). 3asb should consume those, not
  build its own.
- **React Web must be served from the same origin as Rails.** The staff API authenticates with the Devise
  session cookie and a CSRF token, and CORS is deliberately absent (`docs/api/conventions.md` §11). This is the
  biggest infrastructure constraint (FD-03; FD-32 serves the SPA at the origin's root and proxies `/api` to Rails).
- **Recommended shape:** a small npm-workspaces monorepo in this repository. It holds a Vite + React SPA now,
  shared TypeScript packages (tokens, API client, core helpers, i18n), and a slot for an Expo React Native app.
  The native app is **Blocked** until Q1 is decided and token authentication is enabled and verified (FD-13,
  FD-14).
- **Rails stays the single source of truth** for validation, authorization, calculations and state
  transitions. Clients share *presentation* logic only: formatting, envelopes, query definitions. They never
  share business rules.

---

## 2. What exists today (facts)

### 2.1 This repository

- Brand documentation (`docs/brand/`) and vendored Claude skills (`.claude/skills/`). There is no
  application code, no `package.json`, and Node 22.23.2 / npm 10.9.8 on the workstation.

### 2.2 Work Pulse backend

| Area | Fact | Source |
|---|---|---|
| Stack | Rails 8 modular monolith, Hotwire (Turbo + Stimulus), importmap, Propshaft, Puma + Thruster, PostgreSQL 16. Production (audit 2026-12-22): Docker Compose behind host Nginx; Rails pages on `workpulse.info` (the backend host, `APP_HOST`); this app on its own canonical origin `https://3asb.com`, whose Nginx passes `/api/*` to Rails (FD-48) | `Gemfile`, `Dockerfile`, `docker-compose.yml` |
| Existing web UI | Server-rendered ERB, already bilingual: `<html lang dir>` switches on `I18n.locale` | `app/views/layouts/application.html.erb` |
| API | `/api/v1`, 132 operations (per-operation view: [`api-capability-matrix.md`](api-capability-matrix.md)): 50 marked `x-contract: standard`, the rest legacy. `GET /me` answers with the standard envelope but is not marked | `docs/api/openapi.yaml` |
| API domains | Authentication 24, Payroll 31, Organization 23, Shifts 17, Attendance 10, Employees 7, Employee requests 6, Salary 5, Reports 3, Requests 3, Advances 2, Devices 1 | same |
| Not in the API | Cash and till, finance, inventory, laundry, performance, notifications, password reset | `openapi.yaml`, ADR §5, `authentication.md` |
| Contract enforcement | CI fails when routes and OpenAPI disagree; `operationId`s are stable and listed | `spec/docs/openapi_spec.rb`, `docs/api/operation_ids.txt` |
| Generated client | `@workpulse/api-client` (private, not published): `schema.d.ts` (5,650 lines) and `createWorkPulseClient()` with cookie and CSRF handling. Node 22 and exact versions pinned; CI fails on drift | `clients/api-client/` |
| Mobile | The ADR says a React Native app "already uses the current endpoints". **No such app could be found** on this machine, the `abeinoo` GitHub account or its organization (§11.2) | ADR, Context |

### 2.3 The two response contracts

| | Legacy (most older endpoints, including login and logout) | Standard (50 marked operations, `/me`, all new work) |
|---|---|---|
| Success | `{ success: true, data }` | `{ success: true, data, meta, request_id }` |
| Error | `{ success: false, message, errors }` | `{ success: false, error: { code, message, details[] }, request_id, … }` |
| 401 | Devise body `{ error }` | standard `unauthenticated` |
| Lists | full list (pagination only if requested) | `page` / `per_page` (≤ 100), `filter[...]`, `sort`, `q` |

Rules the clients must respect (`conventions.md`, ADR §6):
- Money is a **decimal string**.
- Times are ISO-8601 with an offset.
- `business_date` is the business day, which rolls over at `business_day_start_hour`. It is not the calendar
  date.
- Permissions returned to the client are UI hints, never an authorization boundary.

### 2.4 Authentication realms

| Realm | Status | For |
|---|---|---|
| Devise **cookie session** + `X-CSRF-Token` on browser writes; token from `GET /api/v1/auth/csrf`, rotated at sign-in | **Live** | React Web (same origin) |
| **Bearer tokens** (`/api/v1/auth/tokens`: 15-minute access, rotating refresh, Keychain/Keystore) | Implemented, **disabled** until the owner enables it (`enabled: false` outside test) | React Native, long term |
| OTP **activation** and self-registration (`/api/v1/auth/activation/*`) | Implemented; gated per business by `features.otp` in `/me` | Both |
| Biometric **device token** | Live | Devices only, never users |

`GET /api/v1/me` is the client's bootstrap. It returns the user, employee, business context (timezone,
currency, default locale, business date), effective permissions with their branch reach, session realm and
locale, and feature flags.

---

## 3. Recommended architecture

```
                         same origin  (https://3asb.com, FD-32, FD-48)
   ┌────────────────────────────────────────────────────────────────┐
   │  /api/*   → Rails (Devise cookie + CSRF, Pundit, services)      │
   │             proxied first; never caught by the SPA fallback     │
   │  /*       → 3asb web SPA: static files, else index.html         │
   │             (page routes: /, /sign-in, /payroll, …)             │
   │  /app/*   → redirect to /* (legacy URLs from FD-03)             │
   └────────────────────────────────────────────────────────────────┘
                ▲                                 ▲
   apps/web (Vite + React)                apps/mobile (Expo, later)
        │  cookie + CSRF                        │  Bearer tokens (when enabled)
        └──────────────┬────────────────────────┘
                       ▼
   packages/api   generated client: types from Work Pulse openapi.yaml (pinned commit)
   packages/core  envelopes, errors, money, business dates, permission hints, query options
   packages/i18n  ar/en catalogs (ICU), formatters
   packages/tokens draft-then-approved design tokens → CSS variables + TS constants
```

### 3.1 Web application (FD-02)

- **Vite + React + TypeScript, client-rendered SPA.** The whole product sits behind a sign-in, so server
  rendering earns nothing. A Node server (Next.js) would add a second backend that has to relay the Rails
  cookie and CSRF token.
- **Routing: TanStack Router** (FD-06). It gives type-safe, validated search params, which fit the API's
  `filter[...]`, `sort`, `page` and `q`, and it integrates with TanStack Query loaders. Use code-based routes to
  avoid a build plugin.
- **Components: React Aria Components** (FD-07). These are unstyled, accessible primitives with first-class
  RTL, locale-aware number and date handling, and a table with sorting and selection. 3asb styles them with
  brand tokens. No pre-styled kit, so nothing competes with the brand.
- **Styling: CSS Modules + CSS custom properties** generated from `packages/tokens` (FD-08). Vite supports
  this with zero extra dependencies, and logical properties work natively.
- **Hosting:** static files at the **root (`/`) of the frontend's origin**, with `/api` on the same origin
  proxied to Rails (FD-32, Approved; it supersedes FD-03's `/app` base path).
  - **Page routes** are root paths: `/`, `/sign-in`, `/payroll`, and so on.
  - **API routes** stay under `/api/...` on Rails, unchanged.
  - **The hosting layer** (outside this repository) proxies `/api` to Rails, keeping `Host`. It answers any other
    non-file request with `index.html`, never intercepting `/api`. It caches `/assets/*` long-term and does not
    cache `index.html`.
  - **Legacy `/app/...` URLs** need a redirect to the same path at the root. Without one, they show the app's
    not-found screen.
  - In development, Vite proxies `/api` to Rails on `localhost:3000`.
  - This is not a decision on the final 3asb domain or brand, which FD-03 left Deferred.
- **Browser support:** the same as Rails `allow_browser versions: :modern` (FD-21): Safari 17.2+, Chrome 120+,
  Firefox 121+, Opera 106+ (actionpack 8.1.4.1).

### 3.2 Monorepo (FD-01)

**Recommendation: yes, a light monorepo in this repository, with Rails left outside it.**

| For | Against, and the mitigation |
|---|---|
| Web and native share types, the API client, tokens, i18n and query definitions; one PR changes both | React Native tooling (Metro) is sensitive to hoisting. Use npm workspaces, which Expo supports, and add `apps/mobile` only when FD-14 is approved |
| One place for lint, typecheck and test rules, and one lockfile | A slower CI as it grows. Add a task runner (Turborepo) only when measured build times warrant it |
| Brand tokens reach both platforms from one source | None significant |

**Rails does not join the monorepo.** It has its own repository, CI, deploy cycle and ADRs, and the backend is
frozen for this work. The integration point is the OpenAPI contract, consumed at a pinned commit (FD-04).

**Tooling:** **npm workspaces** with Node 22, matching `clients/api-client/.node-version`. Already installed,
with no pnpm or Nx. Use TypeScript project references and one shared `tsconfig.base.json`.

### 3.3 Folder structure

```
3asb-web/
├── CLAUDE.md
├── package.json                 # private root; "workspaces": ["apps/*", "packages/*"]; engines node 22
├── package-lock.json
├── .node-version                # 22.x, same as Work Pulse clients/api-client
├── tsconfig.base.json
├── apps/
│   ├── web/
│   │   ├── index.html
│   │   ├── vite.config.ts       # base "/" (FD-32); dev proxy /api → http://localhost:3000 (keep Host, see §6.4)
│   │   ├── src/
│   │   │   ├── main.tsx
│   │   │   ├── app/             # providers (Query, Intl, Locale/Dir, Session), router, shell, error boundary
│   │   │   ├── routes/          # one module per route: sign-in, activation, employees, attendance, …
│   │   │   ├── features/        # per API domain: employees/, attendance/, shifts/, payroll/, requests/, …
│   │   │   │   └── employees/   #   screens, domain components, forms; data via packages/core queries
│   │   │   ├── components/      # 3asb web design system on React Aria (Button, Field, Table, Dialog, …)
│   │   │   ├── styles/          # reset, global, fonts, token CSS import
│   │   │   └── platform/        # web-only adapters: CSRF, session broadcast, document dir/lang
│   │   ├── public/fonts/        # self-hosted woff2 (FD-12)
│   │   └── e2e/                 # Playwright specs (ar + en)
│   └── mobile/                  # NOT created until FD-14 is approved
├── packages/
│   ├── api/                     # vendored generated client (see §5.1)
│   │   ├── src/schema.d.ts      #   byte copy from Work Pulse, never edited
│   │   ├── src/web-client.ts    #   byte copy of clients/api-client/src/index.ts (web: cookie + CSRF)
│   │   └── SOURCE.json          #   Work Pulse commit, file paths, sha256
│   ├── core/                    # pure TypeScript, no DOM, no React Native
│   │   ├── envelope.ts          #   legacy/standard → one Result shape
│   │   ├── errors.ts            #   ApiError (code, status, details, requestId)
│   │   ├── money.ts             #   decimal-string formatting, never float maths
│   │   ├── business-date.ts     #   business-day and timezone helpers
│   │   ├── access.ts            #   permission hints from /me (UI only)
│   │   └── queries/             #   query keys + queryOptions per operationId (client injected)
│   ├── i18n/                    # catalogs/{ar,en}/*.json (ICU), locale resolution, Intl formatters
│   └── tokens/                  # tokens.json (from docs/brand/identity) → dist/tokens.css + dist/tokens.ts
├── tooling/
│   ├── sync-api-client.mjs      # copies + verifies the generated client from a Work Pulse commit
│   └── build-tokens.mjs         # tokens.json → CSS variables and TS constants (no Style Dictionary)
└── docs/
    ├── brand/
    └── architecture/
```

---

## 4. Shared vs platform-specific

### 4.1 Shared (in `packages/*`)

| Package | Contents | Why it is safe to share |
|---|---|---|
| **tokens** | Colour, type scale, spacing, radius, motion durations and easings, transcribed from `docs/brand/identity/*` | Values only, with one source; each platform renders them its own way |
| **api** | Generated `paths` / `components` / `operations` types; the web client factory | Generated from the contract; never hand-written (ADR D-5) |
| **core** | Envelope normalisation, `ApiError`, money and decimal-string formatting, business-date helpers, permission-hint helpers, TanStack Query key factories and `queryOptions` | Pure functions over API data. TanStack Query runs on both platforms; the HTTP client is injected, so web (cookie) and native (Bearer) share the same query definitions |
| **i18n** | Domain catalogs (statuses, field labels, API error-code messages) in ar/en, ICU plurals (Arabic has six forms), locale resolution, `Intl` formatters | Same meaning on both platforms; platform-only strings live in each app |
| **validation** (inside core) | **Shape-only** checks for fast feedback: required, length, format the API documents | Never duplicates a Rails rule. The `422 validation_failed` `details[]` from Rails stays authoritative and maps onto fields |

### 4.2 Must not be shared, because it is not the client's job at all

- **Business rules stay in Rails only.** That covers:
  - approval eligibility
  - payroll and salary calculations
  - attendance penalties
  - state transitions
  - who can see whose data
  - the business-day boundary itself

  Clients display what the API returns and send intents. Re-implementing any of these would drift from the
  audited services.
- **Authorization.** `access.permissions` only hides or shows UI. Every action is still checked by Pundit, and
  a `403` is always possible and handled.

### 4.2a Binding constraints (owner, 2026-12-15)

1. Web and native **UI components stay platform-specific**. No shared component package, and no React Native
   Web.
2. Share only:
   - API types and data contracts
   - safe, business-agnostic utilities (formatting, envelopes, query definitions)
   - translations
   - design tokens
3. **Never move into a frontend package:**
   - business rules
   - permission checks
   - approval logic
   - financial calculations

   `access.ts` only reads what `/me` returns to show or hide UI.
4. All draft brand tokens live **only** in `packages/tokens`, are marked draft, and are replaceable in one place.
   No component hard-codes a brand value.
5. The current identity is a **draft**. Nothing in code or docs calls it approved.
6. No invented endpoints and no contract changes.

### 4.3 Platform-specific

| Concern | Web (`apps/web`) | Native (`apps/mobile`, later) |
|---|---|---|
| **Components** | React Aria Components + CSS Modules | React Native primitives + a small 3asb kit on the same tokens |
| **Navigation** | TanStack Router, URL is state (deep links, back button, bookmarkable filters) | Expo Router or React Navigation (FD-14), stacks and tabs, native gestures |
| **Forms** | React Aria fields, native `<form>`, server `422` mapped to fields | RN inputs, keyboard avoidance, native pickers; same error mapping from `core` |
| **Tables and grids** | React Aria `Table`: server-side sort, filter and pagination through `ListQuery` params; sticky header; column priority on narrow widths | No grids. Lists and cards (`FlatList`) with filter sheets, using the same query options |
| **Responsive layout** | Container and media queries, 320 px to wide desktop, logical properties | Single column, safe areas, dynamic type |
| **Session transport** | Cookie + CSRF, cross-tab sync with `BroadcastChannel` | Bearer tokens in Keychain/Keystore, refresh single-flight |
| **RTL mechanics** | `<html dir lang>` switches instantly | `I18nManager.forceRTL` needs an app reload |
| **Motion** | CSS transitions using `motion.md` tokens, `prefers-reduced-motion` | Reanimated (if needed) using the same tokens, honouring Reduce Motion |
| **Icons** | SVG from `docs/brand/identity/iconography/` as React components | `react-native-svg` from the same sources |
| **Fonts** | Self-hosted woff2, `font-display: swap` | Bundled with `expo-font` |

---

## 5. API integration strategy

### 5.1 Consuming the generated client (FD-04)

The client is generated **inside Work Pulse** and is not published. Recommended:

1. `tooling/sync-api-client.mjs` reads a local Work Pulse checkout, or `git archive` at a given commit. It
   copies `clients/api-client/src/schema.d.ts` and `src/index.ts` into `packages/api/src/` **byte for byte** and
   writes `SOURCE.json` (commit, paths, sha256).
2. CI verifies the hashes, so the copy cannot be edited by hand. That respects ADR D-5 ("never hand-written").
3. Upgrading is a reviewed PR that changes the pin. `tsc` then shows every screen that a contract change
   affects.

The alternative is to publish `@workpulse/api-client` from Work Pulse CI to a private registry. That is
cleaner long term, but it changes Work Pulse CI, which is outside this scope. Owner decision Q3: the pinned copy is Approved (FD-04).

### 5.2 One result shape over two contracts

`core/envelope.ts` turns every response into a `Result<T>`, or throws `ApiError { status, code, message,
details, requestId }`:

| Response | Normalised |
|---|---|
| Standard success | `data`, `meta.pagination` |
| Legacy success | `data`, `meta: {}` |
| Standard error | `code` from `error.code`; `details[]` kept for field mapping |
| Legacy error | `code` derived from the HTTP status (`400 → bad_request`, `403 → forbidden`, …); `errors[]` as messages |
| Devise 401 `{ error }` | `code: "unauthenticated"` |

Screens never branch on which contract an endpoint uses; the generated types already describe each
operation's exact payload.

### 5.3 Server state: TanStack Query (FD-05)

- **Query keys** are built from `operationId` plus params (for example `["listEmployees", { page, filter, sort
  }]`), defined once in `core/queries`.
- **Reads:**
  - `staleTime` per domain: short for attendance today, longer for reference data (departments, job titles,
    holidays).
  - Refetch on window focus.
  - Retry GETs up to 2 times, on network errors and 5xx only.
- **Writes:**
  - **No automatic retries and no optimistic updates** for money, approvals, payroll or attendance writes.
    The API has no idempotency keys yet (`conventions.md` §13), so a retried POST can duplicate a record.
  - Invalidate the affected keys after success, and disable the submit control while a write is in flight.
- **Lists:**
  - Standard endpoints: server pagination (`per_page` ≤ 100) with `placeholderData: keepPreviousData`. Filter,
    sort and search live in the URL.
  - Legacy full-list endpoints: fetched whole. Paging and sorting stay client-side only where the list is
    small, and pagination is requested where the endpoint supports `paginate_if_requested`.
- **Errors:**
  - `401` clears the cache and routes to sign-in.
  - `403` shows "not allowed".
  - `404` shows "not found / not in your scope" (Rails answers 404 for out-of-scope records).
  - `409` asks the user to reload.
  - `422` maps to fields.
  - `429` honours `Retry-After`.
  - Every error view shows the `request_id`.
- **Client state:** none beyond React state and context (locale, theme, session snapshot). No Redux or
  Zustand.

### 5.4 Data rules

- **Money:**
  - Keep the decimal string end to end.
  - Format it with `Intl.NumberFormat` using string input (exact decimal), with the business `currency` from
    `/me`.
  - Never `parseFloat` for arithmetic. The client does not compute totals that the API does not return.
- **Times:** display in the **business timezone** from `/me`, not the device's (FD-22).
  - Every code path writes IANA ids, but the model and the OpenAPI text also allow Rails names (§11.3).
  - `core` passes the value to `Intl` as-is when `Intl` accepts it.
  - Otherwise `core` maps a Rails name to IANA, using a static table taken from ActiveSupport. If that fails
    too, it shows times in the offset carried by each ISO-8601 timestamp and reports the unknown value.
- **Business date:** use `business.business_date` from `/me` as "today". Never derive it from the device clock.
- **IDs:** never send `business_id` or similar to choose whose data to read; the API derives the tenant itself.

### 5.5 What the client will not do

The client will not:
- call undocumented routes, such as the HTML `PATCH /locale` or `/preferences/locale`
- invent endpoints
- show features the API lacks (cash, inventory, laundry, password reset, notifications) as if they existed

Where Rails has a page and the API does not, the SPA may **link out** to the existing Rails UI on the same
origin (FD-19, Approved).

---

## 6. Authentication and session

### 6.1 Web: cookie session + CSRF (live today)

```
boot         GET  /api/v1/me            200 → signed in (context cached)      401 → /sign-in
sign-in      GET  /api/v1/auth/csrf      → token T0
             POST /api/v1/auth/login     X-CSRF-Token: T0, { login, password } → 200 (legacy payload) + cookie
             GET  /api/v1/auth/csrf      → token T1   (rotated at sign-in; T0 is now refused)
             GET  /api/v1/me             → context
writes       every non-GET carries X-CSRF-Token: <current token>   (the vendored web client does this)
sign-out     DELETE /api/v1/auth/logout  → clear Query cache, broadcast "signed-out" to other tabs
```

- **No credential or session data** is stored in `localStorage` or `sessionStorage`; the only stored value is the language preference (FD-16). The cookie is httpOnly and managed by Rails. The
  CSRF token lives in memory only.
- **A login failure is always the same generic 401.** The API deliberately does not reveal whether an account
  exists. The UI shows one message.
- **CSRF refusal is a plain `403 forbidden`**, the same code as a permission failure
  (`Api::V1::BaseController#render_csrf_refused`). On a 403 for a write, the client re-reads the CSRF token
  silently and asks the user to try again. **It does not auto-retry**, because the two causes can't be told
  apart and writes are not idempotent.
- **Tabs:** a sign-in or sign-out in one tab rotates or ends the session for all of them. A `BroadcastChannel`
  tells the other tabs to re-read the token or go to sign-in.
- **Activation and self-registration** (`/auth/activation/*`, `/registration_links/resolve`, `/registration_requests*`) appear only when
  `features.otp` in `/me` (or the business's link) enables them. Password recovery does not exist in the API,
  so the UI shows "ask your administrator" instead.
- **Deactivation:** a deactivated user's next request is a `401`, which is handled like an expired session.

### 6.2 Native: Bearer tokens (when the owner enables them)

- `POST /auth/tokens` with a device `{ name, platform, app_version, install_id }`.
- Access and refresh tokens are stored in Keychain/Keystore through `expo-secure-store`.
- Send `Authorization: Bearer`.
- **Refresh:**
  - Single-flight: one refresh at a time; others wait.
  - The server's 10-second grace returns the same pair for a retried refresh.
  - A refresh failure signs the user out.
- **Devices:** a "my devices" screen uses `GET/DELETE /auth/sessions`.
- **Cookie fallback:** until tokens are enabled, a native app would have to use the cookie session without
  CSRF. The backend logs that as a known gap (`authentication.md`, Known gaps 1–2). **Recommendation: do not
  build the 3asb native app on the cookie realm**; wait for tokens (FD-13).

### 6.3 Authorization in the UI

- `/me` `access.permissions` and `access.scopes` decide **what to show**: navigation items, buttons, branch
  pickers limited to `access.branches`.
- Pundit still decides **what is allowed**, so every screen handles `403` and `404` even when the UI hid the
  action.

### 6.4 Development proxy detail

Rails checks the `Origin` of browser writes. The Vite proxy must **keep the browser's `Host`** (not
`changeOrigin`) so that `Origin: http://localhost:5173` matches the host Rails sees. Otherwise every write is
refused with 403. Verify this in Phase 2, against Rails' development `config.hosts`.

---

## 7. RTL and LTR architecture

| Layer | Rule |
|---|---|
| **Locale state** | One `locale` (`ar` \| `en`) drives `dir`, messages and formatters together. Initial value: `/me` `user.preferred_locale` → `session.locale` → `business.default_locale` → browser language → `ar`. This mirrors the Rails order. |
| **Document** | `<html lang="ar" dir="rtl">` / `<html lang="en" dir="ltr">`, set before first paint. React Aria's `I18nProvider` gets the same locale. |
| **CSS** | Logical properties only (`margin-inline-start`, `inset-inline-end`, `text-align: start`), per `CLAUDE.md` and `better-layout`. A lint rule bans physical `left` and `right` except for physical geometry. |
| **Icons** | Directional icons (back, next, chevrons, send) mirror in RTL; others (clock, check, brand seal) never mirror. Each icon declares which kind it is. |
| **Bidi text** | User data (names, branch names, notes) is wrapped in `<bdi>` or `dir="auto"`. Phone numbers, employee codes and IBANs are isolated LTR runs. |
| **Numbers** | Formatted with `Intl.NumberFormat(locale, { numberingSystem })`. Which digits the Arabic UI shows, Arabic-Indic (٠–٩) or Latin, is **Deferred** until the launch market is chosen (FD-17). Until then, `core` takes the numbering system as one setting, so the decision is a single change. `typography.md` notes that neither brand font has tabular Arabic-Indic digits. |
| **Dates** | Gregorian, formatted in the business timezone. Hijri display is **Deferred** with the launch market (FD-17); the calendar is one setting in `core`. |
| **Plurals** | ICU messages; Arabic needs `zero/one/two/few/many/other`. |
| **Language switch** | Web: instant, no reload. The API has **no endpoint to save the preferred locale**, so the choice is **stored locally on the device** (FD-16, Approved): `localStorage` key `3asb.locale` on web, device storage on native. It holds no credential. Server error messages may still arrive in the server-resolved locale, so the UI translates known `error.code` and `details[].code` itself and uses the server text only as a fallback. |
| **Native** | `I18nManager.allowRTL` / `forceRTL`, then an app reload on switch; `start`/`end` styles only. |
| **Testing** | Every component test and every E2E flow runs in both `ar` and `en` (§8). |

---

## 8. Testing strategy

| Level | Web | Native (later) | Shared packages |
|---|---|---|---|
| **Unit** | Vitest | Jest (`jest-expo`) | Vitest: money strings, business dates, envelope normalisation, ICU plurals for Arabic, timezone mapping |
| **Component** | Vitest + Testing Library (jsdom), rendered in `ar` and `en` | React Native Testing Library | — |
| **API mocking** | MSW handlers typed with the generated `paths`, so a mock cannot drift from the contract | MSW (native mode) or injected fake client | — |
| **Contract** | `tsc` against the pinned `schema.d.ts`; a sync PR fails to compile where the contract changed | same | same |
| **End to end** | Playwright against a **real local Rails** with seed data, for sign-in, CSRF rotation, 401/403, one list with filter/sort/page, one write with a `422`. Run each flow in `ar` and `en`. | Maestro flows (external CLI, nothing added to the repo) | — |
| **Accessibility** | `@axe-core/playwright` on every E2E page in both directions; keyboard-only paths; `better-accessibility` reviews | Accessibility labels, roles and dynamic type checks | — |
| **Responsive** | Playwright at 320 / 768 / 1280; `viewport-audit` skill on demand | Small and large device profiles | — |
| **Visual** | Not in Phase 1; reconsider once the component set settles | — | — |

**CSRF and session behaviour cannot be proven with mocks.** At least the auth suite must run against Rails.
Mocks cover everything else, for speed.

---

## 9. Dependencies (installed in Phase 2)

Exact versions are pinned (`--save-exact`), as Work Pulse does. Installed versions are listed in §10.3.

### 9.1 Web runtime

| Package | Why it is needed |
|---|---|
| `react`, `react-dom` | UI runtime |
| `openapi-fetch` | Required by the generated client; pinned to Work Pulse's `0.17.0` |
| `@tanstack/react-query` | Server-state cache, invalidation and retries (§5.3) |
| `@tanstack/react-router` | Routing with type-safe, validated search params for list filters (FD-06) |
| `react-aria-components` | Accessible, unstyled primitives with built-in RTL and locale support; includes `@internationalized/date` (FD-07) |
| `react-intl` | ICU messages with Arabic plurals, number and date formatting (FD-09) |

### 9.2 Web development

| Package | Why |
|---|---|
| `typescript` | Typecheck; match Work Pulse's `5.9.x` |
| `vite`, `@vitejs/plugin-react` | Dev server with the `/api` proxy, production build, CSS Modules |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` | Unit and component tests |
| `msw` | Contract-typed API mocks |
| `@playwright/test`, `@axe-core/playwright` | E2E and accessibility; also what the `viewport-audit` skill expects |
| `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` | Lint and accessibility lint |

### 9.3 Not added (and why)

| Package | Why not |
|---|---|
| Next.js / Remix server | A second backend that would have to relay the cookie and CSRF token; no SEO need behind a sign-in |
| Redux / Zustand | No client state that context cannot hold |
| Axios | `openapi-fetch` is already the contract client |
| Tailwind | Alternative in FD-08 |
| A pre-styled UI kit (MUI, Chakra, shadcn) | It would compete with the brand system |
| Zod / react-hook-form | Revisit when a real form needs them (FD-10) |
| Storybook | The `variant` and `state-machine` skills cover component states without a permanent dependency (FD-20, Deferred) |
| Style Dictionary | A small script builds tokens (FD-11) |
| Turborepo / Nx / pnpm | npm workspaces suffice at this size |

### 9.4 Native (Blocked: FD-13, FD-14)

`expo`, `expo-router` (or React Navigation), `expo-secure-store`, `expo-localization`, `expo-font`,
`react-native-svg`, `jest-expo`, `@testing-library/react-native`. FormatJS `Intl` polyfills only where Hermes
lacks an API (verify at that time).

---

## 10. Phased implementation plan

The owner gates each phase.

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| **0. Decisions** | Architecture direction and Q2–Q13 | Done 2026-12-15 | Done |
| **1. Foundation** | Workspace, tooling, `packages/api`, `packages/core`, `packages/i18n`, `packages/tokens`. **No screens, no React.** Detail in §10.1 | §10.1 acceptance list | **Implemented 2026-12-16; awaiting owner review** (§10.2) |
| **2. Session and shell** | Sign-in (CSRF → login → rotate → `/me`), sign-out, cross-tab sync, 401/403 handling, app shell with `ar`/`en` and `rtl`/`ltr`, permission-driven navigation, error view with `request_id`, self-hosted fonts | Playwright auth suite passes against local Rails in both languages; axe clean | **Approved by the owner 2026-12-16** (§10.3) |
| **3. First vertical slice** | One **standard-contract** domain end to end, for example Organization (branches, departments): list with filter, sort, search and pagination in the URL; detail; create and edit with `422` mapping | E2E + component tests in both directions; `viewport-audit` and `interface-review` run on the slice | **Discovery done 2026-12-16; plan awaiting owner approval** ([`phase-3-organization-plan.md`](phase-3-organization-plan.md)) |
| **4. Workforce domains** | Employees, shifts, attendance, employee requests, advances, payroll. Read screens first, writes second; payroll and money writes last, with no retries. Cash, inventory and laundry appear only as links to the Rails pages (FD-19) | Each domain: tests for success, 401, 403, 404, 422 | Proposed |
| **5. Same-origin hosting** | Static deploy at the origin's root (`/`) with `/api` proxied to Rails (FD-32, superseding FD-03's `/app`), with SPA fallback, a `/app/...` → `/...` redirect, cache headers and CSP, plus a staging smoke test | Sign-in and one write work on staging | Proposed. Needs whoever runs deployment |
| **6. Mobile** | `apps/mobile` with Expo, reusing `core`, `i18n` and `tokens` | Separate plan | **Blocked** (Q1, FD-13) |

### 10.1 Phase 1, exactly (Approved 2026-12-16, implemented)

**Goal:** the shared, framework-free foundation, so that Phase 2 starts on verified contracts, tokens and
formatters. Nothing renders, and no React is installed.

**Files created:**

| Path | Content |
|---|---|
| `package.json` | Private root, `"workspaces": ["packages/*", "apps/*"]`, `engines.node` `>=22 <23`, scripts `typecheck`, `lint`, `test`, `verify` (all three, plus the API hash check) |
| `.node-version`, `.npmrc` | `22.23.2`; `save-exact=true` |
| `tsconfig.base.json` | `strict`, `noUncheckedIndexedAccess`, ES2022, `moduleResolution: Bundler`; project references per package |
| `eslint.config.js` | typescript-eslint recommended + `no-restricted-syntax` banning `parseFloat` and `Number()` in `core/money.ts` |
| `packages/api/` | `src/schema.d.ts` and `src/web-client.ts`, copied byte for byte from Work Pulse `main` (commit pinned at sync time); `SOURCE.json` with commit, paths and sha256; `index.ts` re-exporting the types |
| `tooling/sync-api-client.mjs` | Copy from a Work Pulse path at a commit (`git -C <path> show <commit>:<file>`), write `SOURCE.json`; `--check` mode verifies hashes. Node built-ins only |
| `packages/core/` | `envelope.ts` (legacy and standard → `Result`), `errors.ts` (`ApiError`, Devise 401, status → code), `money.ts` (decimal string → `Intl.NumberFormat` string input, no floats), `timezone.ts` (§5.4, with the ActiveSupport name table), `business-date.ts`, `access.ts` (read-only helpers over `/me` `access`), `locale.ts` (resolution order of §7, numbering system and calendar as settings) |
| `packages/i18n/` | `catalogs/{ar,en}/common.json` with only API error-code messages (`unauthenticated`, `forbidden`, `not_found`, `conflict`, `validation_failed`, `business_rule_violation`, `rate_limited`, `internal_error`, `bad_request`); a test that both catalogs have the same keys. Arabic strings marked for native review |
| `tooling/build-tokens.mjs`, `packages/tokens/` | `tokens.json` transcribed from `colors.md`, `typography.md`, `motion.md` only, with `"$status": "draft"` and a source path per value; builds `dist/tokens.css` (light + dark custom properties) and `dist/tokens.ts`. No spacing, radius or elevation: the brand docs do not define them |
| Tests (Vitest) | Envelope fixtures taken from the OpenAPI examples; money strings (`"1234.50"`, negative, large, zero) in `ar` and `en`; timezone fallback (IANA, `Riyadh`, unknown); Arabic plural categories; token build is deterministic and every value cites its source |

**Dependencies installed in Phase 1 (dev only, exact versions):**
- `typescript` (5.9.x, the same as Work Pulse)
- `vitest`
- `eslint`, `@eslint/js`, `typescript-eslint`
- `openapi-fetch` `0.17.0`: needed so the vendored `web-client.ts` typechecks

No React, Vite, router or UI library is installed until Phase 2.

**Acceptance:**
- `npm run verify` passes on Node 22: typecheck, lint, tests, API hash check.
- Changing one byte in `packages/api/src/schema.d.ts` makes `verify` fail.
- `tokens.json` has no value that is not in the brand docs, and every value is marked draft.
- No file outside this repository changes. Work Pulse is read through `git show` only.
- Nothing is committed until you ask.

**Not in Phase 1:**
- screens
- fonts
- routing
- auth calls against Rails
- CI workflow files (this repository has no git remote yet, §11.4)
- mobile

### 10.2 Phase 1 as built (2026-12-16)

`npm run verify` passes on Node 22.23.2: API hash check, token traceability, typecheck, lint, 135 tests.

| Item | Value |
|---|---|
| API client source | Work Pulse `c59055c0a27f3abce432bc0955e86ea8706cb759`; `schema.d.ts` sha256 `5c96155f…f84c9`, `web-client.ts` sha256 `0645762a…36760` (full values in `packages/api/SOURCE.json`) |
| Dev dependencies (root, exact) | `typescript` 5.9.3, `vitest` 5.1.2, `eslint` 10.17.0, `@eslint/js` 10.0.1, `typescript-eslint` 8.76.0, `openapi-fetch` 0.17.0 |
| Tokens | 105, all `"$status": "draft"`, each traced to a line in `colors.md`, `typography.md` or `motion.md` by `tooling/build-tokens.mjs --check` |

**Deviations from §10.1, all within the approved scope:**
- `engines.node` is `>=22.13 <23`: ESLint 10 requires Node 22.13 or later.
- Typecheck runs `tsc -p` per package instead of project references. Each package has a source config (`skipLibCheck: false`, no DOM in `core`, `i18n` or `tokens`) and a test config (`skipLibCheck: true`), because Vitest's own declaration files need DOM or Node types and `@types/node` is not an approved dependency. Tooling and its tests are plain `.mjs` for the same reason.
- `vite` 8.4.4 is in `node_modules` as a required peer of Vitest. It is not declared by any package and builds nothing.
- `openapi-fetch` is a root dev dependency in Phase 1. When the web app consumes the client (Phase 2) it becomes a runtime dependency.
- `@3asb/api` has two entry points: `.` (contract types only, safe for native) and `./web` (the vendored cookie + CSRF client, DOM).
- Envelope fixtures come from Work Pulse `docs/api/conventions.md` §3–4 and the OpenAPI response descriptions, because `openapi.yaml` has no response-body examples. Each fixture is typed against the schema with `satisfies`.
- A legacy `422` maps to `validation_failed` (the body does not say whether it was validation or a business rule); the server text is kept.
- Dark mode switches only the 7 roles for which `colors.md` gives both a light and a dark value, through `prefers-color-scheme`. A manual theme switch is a Phase 2 decision.
- `figure-lg` has one line height in `typography.md` (1.1); it is used for both scripts.

**Brand gaps found (not invented):** no dark values for warning, info, receipt, the status tints or form borders; no spacing, radius, elevation or breakpoints.

### 10.3 Phase 2 as built (2026-12-16, approved by the owner 2026-12-16)

**Installed runtime** (`apps/web`, unless noted): `react` 19.3.1, `react-dom` 19.3.1, `@tanstack/react-query`
5.108.7, `@tanstack/react-router` 1.171.0, `react-aria-components` 1.23.0, `react-intl` 12.2.3; `openapi-fetch`
0.17.0 moved to `packages/api` dependencies.

**Installed development** (root): `vite` 8.4.4, `@vitejs/plugin-react` 6.3.1, `jsdom` 31.3.0,
`@testing-library/react` 16.3.3, `@testing-library/user-event` 14.6.15, `msw` 3.0.11, `@playwright/test` 1.66.0,
`@axe-core/playwright` 4.14.1, `eslint-plugin-react-hooks` 7.1.1, `eslint-plugin-jsx-a11y` 6.10.2, plus
`@types/react` 19.3.4 and `@types/react-dom` 19.3.0 (owner-approved). `@testing-library/dom` 10.4.2 arrived as a
required peer. `eslint-plugin-jsx-a11y` declares ESLint ≤ 9, so an npm `overrides` entry pins it to the
workspace ESLint 10; its rules were shown to fire.

**Built:** sign-in and sign-out (§6.1 flow), cross-tab sync, 401 return-to-sign-in with a safe redirect,
Arabic and English with `rtl`/`ltr`, per-locale favicon and logo, app shell (header, sidebar from 48rem, modal
menu below it), permission-driven navigation from `/me` `access.permissions`, global and inline error views with
`request_id`, loading, empty and error states, self-hosted fonts.

**Deviations from the plan:**
- Fonts are the upstream TTFs, unmodified (no WOFF2 converter; the OFL Reserved Font Name makes modified
  files sensitive). Sources and hashes in `apps/web/src/fonts/SOURCE.json`.
- Navigation is text-only: the brand icon set does not cover every section.
- Section pages are placeholders that fetch nothing. Workforce screens are out of scope.
- Spacing, radius and breakpoint values are provisional (`layout.css`), not brand tokens.
- Rails link-outs (FD-19) are not built yet.
- The permission names that drive navigation come from contract prose, not a schema enum (CG-003).

**Evidence:** `npm run verify` (240 unit and component tests); 35 Playwright tests against local Work Pulse on a
separate synthetic database (`apps/web/e2e/README.md`); screenshots in `docs/architecture/phase-2-screens/`.

## 11. Decisions, investigations and blockers

### 11.1 Owner decisions (2026-12-15)

| # | Question | Decision | Status | Decision log |
|---|---|---|---|---|
| Q1 | Is 3asb mobile the existing React Native app? | Investigate first (§11.2); do not assume | **Blocked**: the app could not be found | FD-14 |
| Q2 | Hosting and domain | `/app` on the existing Rails domain, as the **initial** deployment only. Not a decision on Work Pulse as the final 3asb domain or brand. **Base path superseded by FD-32:** the SPA is served at `/` | Approved (initial) · base path superseded (FD-32) · final domain **Deferred** | FD-03, FD-32 |
| Q3 | API client delivery | Pinned copy with hash verification in CI | Approved | FD-04 |
| Q4 | Language preference | Stored locally on the device for now | Approved | FD-16 |
| Q5 | Numerals and Hijri calendar | Decide with the launch market | Deferred | FD-17 |
| Q6 | Draft tokens in code | Allowed, centralised, replaceable, explicitly marked draft | Approved | FD-11 |
| Q7 | First web release scope | Workforce features only | Approved | FD-18 |
| Q8 | Links to Rails pages | Allowed for cash, inventory and laundry | Approved | FD-19 |
| Q9 | Styling | CSS Modules | Approved | FD-08 |
| Q10 | Storybook | Deferred | Deferred | FD-20 |
| Q11 | Timezone format | Investigated (§11.3) | Proposed handling; production check requested | FD-22 |
| Q12 | Browser support | Follow Rails `allow_browser versions: :modern` | Approved | FD-21 |
| Q13 | Token authentication | Enable and verify before any mobile implementation | Approved as a gate · mobile **Blocked** until done | FD-13 |

### 11.2 Q1 findings: the existing React Native app

**Result: it could not be found, and nothing available proves it exists today.**

| Where I looked | Found |
|---|---|
| This machine, home directory to depth 4 (every `package.json` naming `react-native` or `expo`; any `app.json`, `Podfile`, `pubspec.yaml`) | Nothing |
| `~/RubymineProjects` (Work Pulse, 70+ Work Pulse worktrees, `gedosalon-web`, `mrsool-backend`, `platform`, others) | No mobile project |
| GitHub `abeinoo` (31 repositories) and the `Backbone100-100` organization (via `gh`, read only) | No React Native, Expo, Flutter or native repository. `GedoSalon-Web` is a stand-alone Next.js + Prisma + SQLite website (last commit 2026-09-15) that never calls Work Pulse. `Backbone100-100/salonak` is a private Ruby repository last updated 2022 |
| Work Pulse code | `/api/v1` comments name a mobile client: `attendance_controller.rb` ("used by the mobile app on load"), `login_payload.rb` ("kept for existing mobile clients"), `me_serializer.rb` ("React Native"). Mobile check-in logs `source: "mobile"` and is gated by `allow_mobile_attendance`. The API dates from the 2026-05-13 "phase 1" commit |
| Work Pulse history | Every "mobile" commit (for example #197, #200) is the **responsive Rails web UI** (bottom navigation below 1024 px, a PWA manifest and install banner), not a native app. The Rails UI never calls `/api/v1` |
| Local development logs (`log/development.log`, read only) | **No `/api/v1` request at all**, and no native user agent (okhttp, CFNetwork, Dalvik, Expo, Dart) |
| Work Pulse docs and memory | Only the ADR sentence; no repository, owner, store listing or framework is named |

**What this means:**
- **Repository and location:** unknown. If the app exists, it lives in an account this workstation's GitHub
  login cannot see, or with an outside developer.
- **Framework and architecture:** unknown. "React Native" is stated only in the ADR and one code comment. The
  API shape (cookie login, legacy envelope, `self_service`, `checkin_branch_ids`, mobile check-in) fits a simple
  self-service attendance app.
- **Maintenance:** no evidence of activity. There is no API traffic in local logs. The backend deliberately
  keeps legacy fields "so existing clients do not break", which suggests a client was in use at some point.
- **Can it become the 3asb app?** It can't be assessed until the code is seen.
- **Risks if it is adopted later:**
  - It is built on the cookie realm without CSRF. The backend plans to close that path (`authentication.md`,
    Known gaps 1–2), so the app must move to tokens anyway.
  - It depends on legacy envelopes and fields kept only for it.
  - It probably carries the Work Pulse brand ("نبض العمل" icon, #2d07e573).
  - Its RTL handling, accessibility, test coverage, Expo or bare setup and store ownership are all unknown.
- **Risks if 3asb builds a new app instead:**
  - Two apps on one API during a transition.
  - The old app's users must migrate.
  - The cookie-realm CSRF gap stays open until the old app moves to tokens or is retired.

**What is needed from you:** tell me who built or published the mobile app, and where its code and store
listings are. Alternatively, confirm that no such app is in use.

With access, the assessment covers:
- framework and versions
- API calls compared with `operation_ids.txt`
- auth realm
- RTL and accessibility
- tests
- build and release setup
- store ownership

Until then FD-14 stays **Blocked**, and nothing in Phases 1–5 depends on it.

### 11.3 Q11 findings: business timezone format

**Result: every code path that writes the value uses IANA ids. Rails names are accepted but nothing found
writes them. One production check is requested.**

| Source | Finding |
|---|---|
| Schema | `businesses.timezone` string, `null: false`, default `"UTC"` (`db/migrate/20260507000001_create_businesses.rb`) |
| Validation | `ActiveSupport::TimeZone[timezone]` must resolve (`Business#timezone_recognized`). This accepts **both** IANA (`Asia/Riyadh`) and Rails names (`Riyadh`) |
| Settings UI, the only writer in the app | `admin/settings` uses `timezone_select_options`, whose option **values are `zone.tzinfo.identifier`**, which is IANA (`application_helper.rb`, since the 2026-05-13 "phase 1" commit) |
| Other writers | `db/seeds.rb` sets `Asia/Riyadh`. No other `Business.create`/`.timezone =` exists in `app`, `lib` or `db/seeds.rb`. No data migration ever changed timezone values |
| Tests | Factory default `Asia/Riyadh`. Specs use `Asia/Riyadh` (61), `UTC` (43), `Africa/Cairo` (19), `America/New_York` (2), plus invalid values in validation tests. `spec/requests/api/v1/me_spec.rb` asserts `/me` returns `"Africa/Cairo"` |
| API | `/me` and attendance return the stored string unchanged (`me_serializer.rb:74`, `attendance_controller.rb:82`). The OpenAPI description says "IANA / Rails time zone name", so the **contract permits both** |
| Local development database (read-only session) | 2 businesses: `Africa/Cairo`, `Asia/Riyadh`. Both IANA |

**Residual risk:**
- A business row written outside the settings UI could hold a Rails name such as `Riyadh` or `Cairo`. That
  covers the Rails console, SQL, or before the settings UI existed (2026-05-07 to 2026-05-13).
- `Intl.DateTimeFormat` rejects such names with a `RangeError`.
- `UTC` is accepted by `Intl`.

**Production verification (for an authorized person, read only):**

```sql
-- Run with a read-only login (e.g. wp_backup, docs/adr_database_roles.md DB-5) inside: BEGIN READ ONLY; … ROLLBACK;
SELECT timezone, count(*) AS businesses
FROM businesses
GROUP BY timezone
ORDER BY businesses DESC;
```

Report the distinct values and their counts only, not business names or ids. Any value without a `/` other than
`UTC` (for example `Riyadh`, `Cairo`) is a Rails name.

**Handling (FD-22, Proposed):** the client works either way.
1. Pass the value to `Intl` if it accepts it.
2. Otherwise map it through a static Rails-to-IANA table copied from ActiveSupport's `MAPPING`. This is data,
   not business logic.
3. Otherwise format each timestamp in its own ISO-8601 offset and report the unknown value with the
   `request_id`.

If production shows Rails names, the data cleanup is a separate backend decision, not frontend work.

### 11.4 Remaining blockers and open items

| Item | Blocks | Needs |
|---|---|---|
| Mobile app not found (Q1) | Phase 6 only | Owner: the app's owner and repository, or confirmation that it is not in use |
| Token realm not enabled or verified (Q13) | Phase 6 only | Owner and operations: encryption keys, enable `api_tokens`, verification against a staging app |
| Production timezone values (Q11) | Nothing; the fallback covers it | Authorized person: the read-only query above |
| Spacing, radius, elevation and breakpoint tokens are not in the brand docs | Brand-level spacing; Phase 2 uses provisional values in `apps/web/src/styles/layout.css`, labelled as not brand tokens | Brand identity work (`brand-identity` skill) and owner approval; not invented in code |
| No git remote for this repository | CI workflow files (Phase 1 runs `npm run verify` locally) | Owner: where 3asb-web will be hosted |
| Root-domain deployment (FD-32): `/api` proxy, SPA fallback, `/app/...` redirect, cache headers | Phase 5 | Whoever runs deployment; a change outside this repository |
| Final 3asb domain and brand on the web | Later | Trademark and domain checks (Discovery Q3); Deferred |
| Identity sign-off | Nothing in Phase 1 (tokens stay draft) | Owner, after blind-reading tests |
| Display numerals (FD-17) | Nothing; Phase 2 uses Latin digits and the Gregorian calendar, marked provisional in `apps/web/src/config/format.ts` | Owner decision |
| Arabic shell copy | Release; it is marked `needs-native-review` | Native Arabic review |
| `work_pulse_development` appears to hold production-derived data | Nothing in 3asb; it was not used | Owner and Work Pulse maintainers |

## 12. Risks

| Risk | Mitigation |
|---|---|
| Same-origin hosting needs infrastructure work outside this repository | Root-domain hosting is approved (FD-32, superseding FD-03's `/app`); arrange the deploy change with operations before Phase 5 |
| Contract drift between Work Pulse and the vendored client | Pinned commit + hash check + `tsc`; upgrades are explicit PRs |
| Duplicate writes on flaky networks (no idempotency in the API) | No automatic write retries; disabled submit while pending; clear "did it save?" states |
| Legacy endpoints return full lists that may be large | Measure; request pagination where `paginate_if_requested` exists; virtualise long tables |
| API error text in a different language from the UI (FD-16) | Translate by `error.code` and `details[].code` client-side |
| The brand promises more than the API serves (D1) | Workforce-only scope (FD-18) and links to Rails pages (FD-19); never show a feature the API cannot back |
| Identity is still a draft | Tokens are marked draft; one source, so a later approval is a single change |
