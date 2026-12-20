# 3asb frontend decision log

Companion to [`frontend-architecture.md`](frontend-architecture.md). One entry per decision.

**Statuses:**

| Status | Meaning |
|---|---|
| **Approved** | Decided by the owner. FD-00 is approved in Work Pulse and inherited here |
| **Proposed** | Recommended; waiting for owner approval |
| **Blocked** | Cannot proceed until the named prerequisite is met |
| **Deferred** | Deliberately postponed until the named trigger |

Changing an Approved entry needs a new entry that supersedes it. The architecture direction was approved by the
owner on 2026-12-15. Entries covered by that approval are marked "Approved (direction)".

| ID | Decision | Status | Since |
|---|---|---|---|
| FD-00 | Work Pulse API decisions are inherited, not reopened | Approved (Work Pulse D-4, D-5, D-6) | 2026-12-13 |
| FD-01 | npm-workspaces monorepo in this repository; Rails stays outside | Approved (direction) | 2026-12-15 |
| FD-02 | Web app: Vite + React + TypeScript SPA | Approved (direction) | 2026-12-15 |
| FD-03 | `/app` on the existing Rails domain as the initial deployment | Approved (Q2) · base path **superseded by FD-32** · final domain Deferred | 2026-12-15 |
| FD-04 | Pinned, hash-checked copy of the generated API client | Approved (Q3) | 2026-12-15 |
| FD-05 | TanStack Query for server state; no automatic write retries | Approved (direction) | 2026-12-15 |
| FD-06 | TanStack Router | Approved (direction) | 2026-12-15 |
| FD-07 | React Aria Components as the primitive layer | Approved (direction) | 2026-12-15 |
| FD-08 | CSS Modules + CSS custom properties from tokens | Approved (Q9) | 2026-12-15 |
| FD-09 | react-intl (ICU) for messages and formatting | Approved (direction) | 2026-12-15 |
| FD-10 | Rails owns validation; client checks are shape-only | Approved (direction) | 2026-12-15 |
| FD-11 | Draft tokens centralised in `packages/tokens`, marked draft, replaceable | Approved (Q6) | 2026-12-15 |
| FD-12 | Self-host the brand fonts | Approved (direction) | 2026-12-15 |
| FD-13 | Native authenticates with Bearer tokens only; tokens enabled and verified first | Approved (Q13) · native work Blocked until done | 2026-12-15 |
| FD-14 | Native app: which app, and Expo if new | **Blocked** (Q1: existing app not found; FD-13) | 2026-12-15 |
| FD-15 | Testing stack | Approved (direction) | 2026-12-15 |
| FD-16 | Language preference stored locally on the device | Approved (Q4) | 2026-12-15 |
| FD-17 | Numeral system and Hijri calendar | **Deferred** until launch-market selection (Q5) | 2026-12-15 |
| FD-18 | First web release: workforce features only | Approved (Q7) | 2026-12-15 |
| FD-19 | Link to existing Rails pages for cash, inventory and laundry | Approved (Q8) | 2026-12-15 |
| FD-20 | Storybook | **Deferred** (Q10) | 2026-12-15 |
| FD-21 | Browser support follows Rails `allow_browser versions: :modern` | Approved (Q12) | 2026-12-15 |
| FD-22 | Business timezone handling | **Proposed** (Q11 investigated) | 2026-12-15 |
| FD-23 | Sharing boundaries between web, native and packages | Approved (owner constraints) | 2026-12-15 |
| FD-24 | Phase 1 scope (foundation only) | Approved (2026-12-16); implemented, awaiting review | 2026-12-16 |
| FD-25 | 3asb is the product and frontend; Work Pulse stays the backend, unrenamed | Approved (permanent, owner) | 2026-12-16 |
| FD-26 | Backend bugs and contract gaps are reported in `docs/backend-bugs/`, never fixed from here | Approved (owner) | 2026-12-16 |
| FD-27 | Phase 2 scope (session and shell) and its dependencies | Approved (2026-12-16); implemented and accepted (2026-12-16) | 2026-12-16 |
| FD-28 | Phase 3 scope and plan: Organization vertical slice | **Proposed** (discovery done; awaiting owner approval) | 2026-12-16 |
| FD-32 | Serve the 3asb frontend from the root domain (`/`, not `/app`) | Approved (owner); supersedes FD-03's base path; implemented; merged in PR #1 (`93f6f01`, 2026-12-20) | 2026-12-20 |

---

## FD-00: Work Pulse API decisions are inherited

**Status:** Approved, inherited from `docs/adr_api_contract_and_clients.md` (owner decisions D-4, D-5, D-6, 2026-12-13).

The following are inherited:
- **Two contracts:** legacy endpoints stay legacy, and every new endpoint uses the standard contract.
- **Web authentication:** cookie session + CSRF, same origin, no CORS.
- **Native authentication:** Bearer tokens, which are implemented but disabled.
- **Generated client:** OpenAPI is the contract, and the TypeScript client is generated, never hand-written.
- **Scope:** laundry is in scope for future API work; notifications are out; password recovery, payslips, shift
  swaps and leave requests are product gaps.

**Consequence for 3asb:** the frontend adapts to these. It never asks for a contract change as part of
frontend work.

---

## FD-01: npm-workspaces monorepo in this repository

**Status:** Approved (direction, 2026-12-15). `apps/mobile` is not created while FD-14 is Blocked.

**Context:**
- Web now and React Native later need the same types, API client, tokens, translations and query definitions.
- The Rails backend lives in a separate repository with its own release cycle, and it is frozen for this work.

**Decision:**
- `3asb-web` becomes a monorepo: `apps/web`, a future `apps/mobile`, and `packages/{api,core,i18n,tokens}`.
- It uses npm workspaces on Node 22.
- Rails is not part of it.

**Alternatives:**

| Option | Why not |
|---|---|
| Separate repositories for web, native and shared packages | Shared packages would need publishing and versioning from day one, and every cross-cutting change becomes three PRs |
| Put React inside the Rails app (`jsbundling` / Vite Ruby) | Changes the backend repository and its build; contradicts the frozen-backend rule |
| pnpm / Yarn workspaces | Stricter dependency resolution, but a new tool; Expo's monorepo support works with npm |
| Turborepo / Nx | Useful for caching at scale; premature for one app and four small packages |

**Trade-offs:**
- **Cost:** Metro hoisting needs care when `apps/mobile` arrives, and the monorepo adds root-level config.
- **Benefit:** one lockfile, one lint and typecheck policy, and atomic cross-platform changes.

**Revisit when:** CI time passes about 10 minutes, or the Q1 answer shows the mobile app lives in another
repository. In that case, publish `packages/*` instead.

---

## FD-02: Vite + React + TypeScript SPA

**Status:** Approved (direction, 2026-12-15)

**Context:**
- Every screen sits behind a sign-in, so search engines don't matter.
- Authentication is a Rails cookie, with CSRF checked against `Origin`.

**Decision:** a client-rendered SPA built by Vite, served as static files.

**Alternatives:**

| Option | Why not |
|---|---|
| Next.js / Remix with server rendering | Adds a Node server between the browser and Rails that must relay cookies and CSRF, or run as a BFF (a backend-for-frontend). That is a second backend to secure and deploy, with no SEO need to justify it |
| Create React App | Unmaintained |
| Hotwire (extend the Rails UI) | Not React; no code sharing with React Native |

**Trade-offs:**
- **Cost:** the first paint waits for the JavaScript bundle. Mitigate with route-level code splitting and a
  bundle budget.
- **Benefit:** the simplest possible deployment (static files).

---

## FD-03: Same-origin hosting under a path prefix

**Status:** Approved (Q2, 2026-12-15) as the **initial** deployment strategy. The final 3asb domain and brand on the web are **Deferred**. This does not approve Work Pulse as the 3asb domain.

> **Superseded in part by [FD-32](#fd-32-serve-the-3asb-frontend-from-the-root-domain).** FD-32 replaces this
> entry's frontend base path: the SPA is served at `/`, not `/app/*`. Everything else here stands: same-origin
> hosting, `/api/v1` keeping its path, and the development proxy. The text below is kept as the record of the
> original decision.

**Context:**
- The staff API refuses cross-origin use by design: no CORS, `SameSite=Lax` cookie, CSRF tied to the session.
- Production runs behind Kamal proxy on `workpulse.info`.
- A quick check of `config/routes.rb` found no route under `/app`.

**Decision:**
- The built SPA is served at `/app/*` on the **same host** as Rails, with SPA fallback to `index.html`.
- `/api/v1` and existing Rails pages keep their paths.
- In development, Vite proxies `/api` to `localhost:3000` and preserves `Host`, so Rails' origin check passes.

**Alternatives:**

| Option | Why not |
|---|---|
| A separate subdomain (`app.<host>`) | A different origin: it would need CORS with credentials, which the API forbids |
| Rails serves the build from `public/app` | Couples releases and changes the Rails Dockerfile or CI |
| A separate static container routed by path at the proxy | **Candidate implementation.** Independent deploys, no Rails code change. Path routing must be verified on the current Kamal proxy version |

**Trade-offs:**
- **Cost:** needs an infrastructure change outside this repository, owned by whoever runs deployment, and the
  SPA lives under a path.
- **Benefit:** zero API change and zero CORS.

---

## FD-04: Pinned, hash-checked copy of the generated client

**Status:** Approved (Q3, 2026-12-15)

**Context:**
- `clients/api-client` in Work Pulse is generated and CI-verified, but private and unpublished.
- ADR D-5 forbids hand-writing it.

**Decision:**
- `tooling/sync-api-client.mjs` copies `schema.d.ts` and `index.ts` from a named Work Pulse commit into
  `packages/api`.
- It records the commit and sha256 values in `SOURCE.json`.
- CI fails if the files differ from their recorded hashes.

**Alternatives:**

| Option | Why not (now) |
|---|---|
| Publish `@workpulse/api-client` to a private registry | Cleanest long term, but changes Work Pulse CI |
| Run `openapi-typescript` in this repository against a copied `openapi.yaml` | A second generator configuration that can drift from Work Pulse's pinned one |
| Git dependency on the Work Pulse repository | npm cannot install a subdirectory of a git repository cleanly; it would also pull the whole backend |
| Hand-written client | Forbidden by D-5 |

**Trade-offs:**
- **Cost:** upgrades are manual PRs.
- **Benefit:** every contract change is visible and type-checked before it ships.

---

## FD-05: TanStack Query for server state; no automatic write retries

**Status:** Approved (direction, 2026-12-15)

**Context:**
- Almost all state is server state.
- The API has **no idempotency** for writes (`conventions.md` §13).
- Money and approvals must never be duplicated.

**Decision:**
- Use TanStack Query, with keys and `queryOptions` per `operationId` in `packages/core` so web and native share
  them.
- GETs retry on network errors and 5xx.
- Mutations never retry automatically and are never optimistic for money, approvals, payroll or attendance.
- Invalidate after success.

**Alternatives:**

| Option | Why not |
|---|---|
| SWR | Smaller, but weaker mutation and invalidation tools; less suited to many related lists |
| RTK Query | Pulls in Redux |
| `openapi-react-query` wrapper | Thin and typed, but couples hooks to one client instance; revisit after Phase 3 |
| Hand-rolled `useEffect` fetching | Reinvents caching, deduplication and races badly |

**Trade-offs:**
- **Cost:** one runtime dependency.
- **Benefit:** caching, deduplication, focus refetch and pagination helpers, on both platforms.

---

## FD-06: TanStack Router

**Status:** Approved (direction, 2026-12-15)

**Context:**
- Lists are driven by `filter[...]`, `sort`, `page`, `per_page` and `q`, which should live in the URL.

**Decision:**
- Use TanStack Router with code-based routes, so no build plugin.
- Search params are validated per route.
- Loaders prefetch through TanStack Query.

**Alternatives:**

| Option | Why not |
|---|---|
| React Router (data mode) | Mature and widely known. Search params are untyped strings, so each list re-implements parsing. **A reasonable fallback** if familiarity matters more |
| File-based routing via plugin | Extra build plugin for little gain at this size |

**Trade-offs:**
- **Cost:** a smaller community than React Router.
- **Benefit:** type-safe search params and links that cannot point to a non-existent route.

---

## FD-07: React Aria Components as the primitive layer

**Status:** Approved (direction, 2026-12-15)

**Context:**
- Arabic RTL and English LTR are equal.
- WCAG 2.2 AA is mandatory.
- The brand must not be overridden by a kit's look.

**Decision:**
- Build 3asb's web components on React Aria Components, which are unstyled.
- Style them with CSS Modules and tokens.

**Alternatives:**

| Option | Why not |
|---|---|
| Radix UI primitives | Strong accessibility, but RTL needs a separate direction provider, and there are no date, number or locale utilities |
| shadcn/ui, MUI, Chakra, Mantine | A visual system of their own to fight; larger dependency surface |
| Build primitives from scratch | Months of accessibility work (focus, keyboard, ARIA, screen readers) |

**Trade-offs:**
- **Cost:** one sizeable dependency and a learning curve.
- **Benefit:** locale-aware tables, date fields, number fields, comboboxes and dialogs, with RTL handled.

---

## FD-08: CSS Modules + CSS custom properties

**Status:** Approved (Q9, 2026-12-15)

**Decision:**
- Component styles are CSS Modules.
- Tokens arrive as CSS custom properties from `packages/tokens`.
- Logical properties only.
- Dark mode by swapping variables, using the borrowed "Lights On" dark palette in `colors.md`.

**Alternatives:**

| Option | Why not (now) |
|---|---|
| Tailwind CSS | Fast, with logical utilities (`ms-`, `pe-`) and an `rtl:` variant. But it is a dependency plus a second vocabulary for tokens, and long class lists in a design-system codebase. **Acceptable if the team prefers it** |
| CSS-in-JS (styled-components, Emotion) | Runtime cost and an extra dependency |
| vanilla-extract | Typed tokens, but a build plugin and dependency |

**Trade-offs:**
- **Cost:** more files.
- **Benefit:** zero runtime and zero dependencies, with full CSS features (container queries, `:dir()`, logical
  properties).

---

## FD-09: react-intl (FormatJS) for i18n

**Status:** Approved (direction, 2026-12-15)

**Context:**
- Arabic needs six plural forms.
- Numbers, dates and currency must follow the locale and the business currency.
- The same catalogs should serve native later.

**Decision:**
- Use `react-intl` with ICU messages in `packages/i18n/catalogs/{ar,en}`.
- Formatting through `Intl` in the business timezone.

**Alternatives:**

| Option | Why not |
|---|---|
| i18next + react-i18next | Popular, but ICU needs a plugin; its own plural format is weaker for Arabic |
| Lingui | Good ICU support and a compile step; smaller ecosystem |
| Native `Intl` only | No message catalogs or interpolation |

**Trade-offs:**
- **Cost:** one dependency.
- **Benefit:** standard ICU syntax that translators know, and it works on React Native (with polyfills where
  Hermes lacks an API).

---

## FD-10: Rails owns validation

**Status:** Approved (direction, 2026-12-15)

**Decision:**
- Client checks are **shape-only**: required, length, documented formats, for instant feedback.
- The `422` `details[]` from Rails (`field`, `code`, `message`) maps onto form fields and is authoritative.
- No business rule (eligibility, limits, money rules) is re-implemented in the client.
- Native form and schema libraries (react-hook-form, Zod) are deferred until a real form needs them.

**Alternatives:**

| Option | Why not |
|---|---|
| Zod schemas generated from OpenAPI | Extra generator; schemas only as good as the OpenAPI detail, which is still being filled in per domain |
| Mirror Rails validations in TypeScript | Two sources of truth that drift; contradicts the ADR's "Rails is the single source of truth" |

---

## FD-11: One token source in `packages/tokens`

**Status:** Approved (Q6, 2026-12-15). The tokens are **draft** values; this approves where they live, not the identity.

**Decision:**
- `packages/tokens/tokens.json` is **transcribed** from `docs/brand/identity/{colors,typography,motion}.md`,
  with no new values.
- It is marked draft until identity sign-off.
- `tooling/build-tokens.mjs` emits `tokens.css` (custom properties, light and dark) and `tokens.ts` (for
  native).
- Changing a token needs owner approval (`CLAUDE.md`).

**Alternatives:**

| Option | Why not |
|---|---|
| Style Dictionary | Capable, but a dependency for a few dozen tokens |
| Tokens defined separately per platform | Two sources that drift |

---

## FD-12: Self-host the brand fonts

**Status:** Approved (direction, 2026-12-15)

**Decision:**
- Serve Readex Pro (variable) and IBM Plex Sans Arabic as woff2 from the SPA's own origin. Both are SIL OFL
  (`typography.md`).
- Subset if size demands, and use `font-display: swap`.
- No Google Fonts CDN.

**Why:**
- No third-party request on every page view, for privacy and a simpler Content Security Policy.
- It works offline in development.
- The fonts load from the same origin as the rest of the app.

**Alternative:** `@fontsource` packages. Convenient, but they add dependencies for files that change rarely.

---

## FD-13: Native authenticates with Bearer tokens only

**Status:** Approved (Q13, 2026-12-15). Token authentication must be **enabled and verified** before any mobile implementation; until then native work is **Blocked**.

**Context:**
- Native cookie writes without CSRF are a known, logged gap that the backend plans to close (`authentication.md`,
  Known gaps 1–2).

**Decision:**
- The 3asb native app uses `/api/v1/auth/tokens`.
- Tokens live in secure storage, refresh is single-flight, and devices are managed through `/auth/sessions`.
- Native work does not start until the owner enables the token realm.

**Alternative:** build on the cookie realm now. Rejected, because it depends on the very gap the backend
intends to close.

---

## FD-14: Native app with Expo, added only after Q1 and FD-13

**Status:** **Blocked.** Q1: the existing app could not be found (architecture §11.2). FD-13: tokens are not enabled yet.

**Decision:**
- If the 3asb mobile app is new and lives here, use Expo in `apps/mobile`, with Expo Router.
- It reuses `packages/{api,core,i18n,tokens}`.
- Its components, navigation, forms, lists and RTL switching are native-specific (architecture §4.3).

**Alternatives:**

| Option | Why not |
|---|---|
| Bare React Native CLI | More native build maintenance for no current need |
| React Native Web (one UI codebase) | Compromises web semantics, accessibility and data tables; the platforms differ too much for an operations app |
| Extend the existing React Native app | Possibly the right answer. Depends on Q1 |

---

## FD-15: Testing stack

**Status:** Approved (direction, 2026-12-15)

**Decision:**
- **Web:** Vitest and Testing Library for components, MSW typed by the generated `paths`, Playwright + axe for
  E2E and accessibility. Auth, CSRF and session flows run against a **real local Rails**.
- **Native:** Jest (`jest-expo`) and React Native Testing Library; Maestro for E2E.
- **Both:** every component test and E2E flow runs in `ar` (RTL) and `en` (LTR).

**Alternatives:**

| Option | Why not |
|---|---|
| Jest on web | Slower with Vite; separate transform configuration |
| Cypress | Weaker multi-tab and WebKit coverage; Playwright is also what the `viewport-audit` skill uses |
| Detox for native | Heavier native setup than Maestro |
| Storybook + visual regression now | Heavy; revisit after the component set settles (Q10) |

---

## FD-16: Language preference stored locally

**Status:** Approved (Q4, 2026-12-15)

**Context:**
- The API cannot save `preferred_locale`: there is no `/api/v1` endpoint, and the HTML `PATCH /locale` route is
  not part of the contract.

**Decision:**
- The user's choice is stored on the device: `localStorage` key `3asb.locale` on web, device storage on native.
  No credential is stored with it.
- The initial value follows §7 of the architecture doc.
- API messages may arrive in the server-resolved language, so the UI translates known error codes itself.

**Revisit when:** a separately approved API addition lets clients save the preference.

---

## FD-17: Numeral system and Hijri calendar

**Status:** **Deferred** until the launch market is selected (Q5, Discovery D2).

**Until then:**
- `core` treats the numbering system (`arab` or `latn`) and the calendar as single settings, defaulting to the
  locale's CLDR behaviour, so the decision is one change.
- No Hijri display is built.
- `typography.md` notes that neither brand font has tabular Arabic-Indic digits. Factor that into the decision.

---

## FD-18: First web release covers workforce features only

**Status:** Approved (Q7, 2026-12-15)

**Decision:** React v1 uses only the workforce endpoints that exist in `/api/v1`:
- authentication and `/me`
- organization
- employees
- attendance
- shifts
- employee requests
- advances
- salary
- payroll
- the payroll reports

Nothing in the UI implies cash, inventory or laundry features exist in 3asb.

---

## FD-19: Links to existing Rails pages

**Status:** Approved (Q8, 2026-12-15)

**Decision:**
- For cash, inventory and laundry, the SPA may link to the existing Rails pages on the same origin.
- The links are clearly labelled as opening the existing application.
- They are shown only where `/me` permissions suggest access; Rails still authorizes every page.
- No Rails page is embedded or reskinned.

---

## FD-20: Storybook

**Status:** **Deferred** (Q10, 2026-12-15)

**Until then:** the `variant` and `state-machine` skills render component states on throwaway pages.

**Revisit when:** the web component set stabilises (after Phase 3), or more than one person builds components.

---

## FD-21: Browser support follows Rails

**Status:** Approved (Q12, 2026-12-15)

**Decision:**
- Support the browsers Rails admits with `allow_browser versions: :modern` (actionpack 8.1.4.1): Safari 17.2+,
  Chrome 120+, Firefox 121+, Opera 106+.
- Vite's build target and the E2E browser matrix follow this.
- Features the plan relies on are all inside it: `Intl.NumberFormat` with string decimals, container queries,
  `:dir()`, `BroadcastChannel`.

---

## FD-22: Business timezone handling

**Status:** **Proposed** (Q11 investigated; architecture §11.3)

**Context:**
- Every code path writes IANA ids, but validation and the OpenAPI text also accept Rails names such as
  `Riyadh`.
- `Intl` rejects Rails names.
- Production values are unverified; a read-only check has been requested.

**Decision:**
- `core/timezone.ts` resolves the business timezone in three steps:
  1. Use the value as-is if `Intl` accepts it.
  2. Otherwise map it through a static Rails-to-IANA table copied from ActiveSupport's `MAPPING`.
  3. Otherwise format each timestamp in its own ISO-8601 offset and report the unknown value.
- No backend change.

**Alternatives:**

| Option | Why not |
|---|---|
| Assume IANA only | Breaks on a single Rails-name row |
| Use the device timezone | Wrong for staff travelling or working across borders; contradicts the business-day model |
| Ask the backend to normalise | A backend change; only worth it if production shows Rails names |

---

## FD-23: Sharing boundaries

**Status:** Approved (owner constraints, 2026-12-15)

**Decision:**
1. Web and native UI components stay platform-specific.
2. Shared packages hold only:
   - API types and data contracts
   - safe, business-agnostic utilities
   - translations
   - design tokens
3. Business rules, permission checks, approval logic and financial calculations stay in Rails. They never move
   into a frontend package.
4. Draft brand tokens are centralised and replaceable.
5. The draft identity is never treated as approved.
6. No invented endpoints, and no contract changes.

**How it is checked:**
- Code review.
- An ESLint boundary rule: `packages/*` cannot import React DOM or React Native.
- `core` tests cover formatting only, never outcomes such as "is this approvable".

---

## FD-24: Phase 1 scope

**Status:** Approved by the owner (2026-12-16). Implemented the same day; see architecture §10.2 for the result and deviations. Phase 2 is not approved.

**Decision:** Phase 1 builds the framework-free foundation:
- npm workspaces and TypeScript, ESLint and Vitest configuration
- `packages/api`: the pinned, hash-checked client
- `packages/core`: envelopes, errors, money, timezone, business date, access hints, locale settings
- `packages/i18n`: error-code catalogs in `ar` and `en`
- `packages/tokens`: colour, type and motion transcribed as draft

**Not in Phase 1:** screens, React, fonts, network calls to Rails, CI workflow files, or mobile.

**Dependencies (dev only, exact versions):**
- `typescript`
- `vitest`
- `eslint`, `@eslint/js`, `typescript-eslint`
- `openapi-fetch@0.17.0`

---

## FD-25: Product and backend boundary

**Status:** Approved by the owner as a permanent architecture decision (2026-12-16).

**Decision:**
- **3asb** is the product and frontend brand.
- **Work Pulse** stays the Rails backend project and repository name. It is not renamed or rebranded as part of
  the 3asb frontend work.

| Work Pulse backend owns | 3asb frontend owns |
|---|---|
| Ruby on Rails and PostgreSQL | React Web, and later a new React Native app |
| API contracts and endpoints | UI, UX and navigation |
| Authentication and authorization | Design system and frontend components |
| Business rules and calculations | API integration |
| Data validation and persistence | |

**Integration rules:**
1. 3asb talks to Work Pulse only through its documented API. The pinned client and its OpenAPI contract are
   the source of truth (FD-04).
2. Work Pulse is the source of truth for business rules and permissions. The frontend never duplicates backend
   business logic (FD-10, FD-23).
3. Nothing in 3asb-web renames or modifies the Work Pulse repository.
4. Backend bugs found from the frontend are reported in `docs/backend-bugs/` (FD-26).
5. Frontend and backend development proceed independently.

**Supersedes:** nothing. It makes the boundary in FD-00, FD-10 and FD-23 permanent.

---

## FD-26: Backend bug and contract-gap reporting

**Status:** Approved by the owner (2026-12-16).

**Decision:**
- When frontend work reveals a suspected backend or API problem:
  1. Rule out frontend causes.
  2. Compare the behaviour with the pinned contract.
  3. Write a structured, sanitized report in `docs/backend-bugs/`.
- Reports are classed as confirmed backend bugs, suspected backend bugs, API contract gaps or (reclassified)
  frontend bugs.
- The owner reviews them and transfers approved ones to Work Pulse.
- No backend fix is made from this repository, and no local contract change hides a defect.

**Where:** `docs/backend-bugs/README.md` (workflow, classes, severity, index) and `TEMPLATE.md`.

---

## FD-27: Phase 2 scope (session and shell)

**Status:** Approved by the owner (2026-12-16). Implemented 2026-12-16; accepted by the owner (2026-12-16).

**Decision:**
- Build sign-in, sign-out, Arabic and English, RTL and LTR, the app shell, permission-driven navigation, global
  error handling, loading, empty and error states, and responsive layouts. No workforce screens, no React Native.
- Runtime and development dependencies as approved; exact versions in architecture §10.3.
- Also approved during the phase: `@types/react` and `@types/react-dom`; an npm `overrides` entry so
  `eslint-plugin-jsx-a11y` runs on ESLint 10 (verified); a separate local database, `work_pulse_3asb_e2e`, loaded
  from the existing `schema.rb` with synthetic accounts, for Playwright. No migration was run and no Work Pulse
  file was changed.

**Where:** `apps/web/`, architecture §10.3, `apps/web/e2e/README.md`.

---

## FD-28: Phase 3 scope and plan (Organization)

**Status:** Proposed (2026-12-16). Discovery is done; nothing is implemented. Awaiting owner approval.

**Proposal:**
- Build the Organization vertical slice on 19 of the 23 Organization operations: branches, departments, job titles
  and holidays. The four `…ViaPut` duplicates are not used.
- Lists are server-paged, with URL state. Forms map `422` details. The documented lifecycle and delete flows are
  built, and contract gaps are shown honestly rather than worked around.
- Bundle work comes first: route-level code splitting and size budgets in `npm run verify`.
- Open decisions D1–D8 and assumption A1 are listed in the plan, §13.

**Where:** [`phase-3-organization-plan.md`](phase-3-organization-plan.md), [`api-capability-matrix.md`](api-capability-matrix.md);
new backend reports BB-001, BB-002 and CG-004–CG-008 in `docs/backend-bugs/`.

---

## FD-29: Authentication redesign (phone-first, enumeration-safe)

**Status:** Implemented 2026-12-16 at the owner's request; awaiting owner review. Arabic copy and the Arabic
tagline are drafts that need native review.

**Decision:**
- Two-panel sign-in and onboarding (`AuthLayout`): the form on the reading-start side, a brand panel at the end.
  Its first visual treatment (ink panel, ledger rules) was replaced the same day by FD-30.
- Sign-in asks for the mobile number first (country code plus national number), with email as an alternative.
  **Continue sends nothing**: the API has no call that says whether a number has an account, and adding one would
  enable account enumeration. Everyone reaches the password step. A failed sign-in has one message for every cause,
  as the API's single 401 does.
- "New to 3asb?" is shown to everyone on the first step, never because of the number typed. It offers only what
  Work Pulse supports: first-time activation (`startActivation`, which answers the same whether or not an account
  is waiting) and joining through an invite link (registration requests). Registering a new business is stated as
  unavailable, with no form. Password reset is not in the API; the screen says to ask the business owner.
- Onboarding routes (`/welcome`, `/activate`, `/join`) are lazy-loaded.
- E2E safety: Playwright starts its own Vite server (port 5174, never reusing a running one) against
  `E2E_WORK_PULSE_ORIGIN` (default `127.0.0.1:3001`; port 3000 is refused), and `auth.setup.ts` stops unless `/me`
  names the synthetic business.

**Where:** `apps/web/src/auth/`, `apps/web/src/screens/{SignIn,Welcome,Activate,Join}Screen.tsx`,
`apps/web/src/api/onboarding.ts`, `packages/core/src/phone.ts`; screenshots in
[`auth-redesign-screens/`](auth-redesign-screens/); backend reports CG-009 and CG-010.

---

## FD-30: Auth screens in the Concept 3 (Nuqta) candidate palette

**Status:** Implemented 2026-12-16 at the owner's request, as a **visual direction change only**. This is not an
approval of Nuqta, of its palette or of any final brand identity. Khatm remains the approved direction in
`docs/brand/`, which is unchanged.

**Decision:**
- The eight Concept 3 colours are added as **draft candidate tokens** `candidate.nuqta.*`
  (`--3asb-candidate-nuqta-*`), with values exactly as `brand-ideation.md` §4 and `ideation-boards.html` list
  them. The token check requires a candidate to cite `brand-ideation.md` and keeps every other token citing the
  identity documents only. The Khatm tokens are untouched, so the signed-in app looks as before.
- Only the auth screens use them, by mapping the candidates onto the role tokens inside `AuthLayout`:
  - surfaces are Paper (the form) and Sand (the brand panel and the mobile header);
  - text is Date Ink;
  - primary actions are Marigold with Date Ink text (8.0:1);
  - Teal is the accent for links to other pages, info notices and the desktop tagline line;
  - Pomegranate is for errors (5.45:1 on Paper);
  - secondary text is Date Ink mixed toward Paper (`color-mix`, about 7:1), not a new colour.
- The brand panel is a tile composition from the Nuqta shape kit (squares, quarter- and half-circles, circles,
  the rhombus nuqta) with the logo v1.0 black lockup and the tagline. The logo is not recoloured or redrawn.
  The composition is decoration (`aria-hidden`), not a mark.
- Mobile: a Sand header with the logo, the language switch, a tile strip and the tagline; the form sits on a Paper
  sheet that rises over it.

**Refined (2026-12-16, owner review: direction approved for refinement, not final):**
- One logo per view, at the top-start corner at every size: the horizontal lockup (symbol on the reading-start
  side, so ع leads in RTL), with the language switch on the form column's end edge. The bar shares the form's
  column, so the logo sits on the form's start edge. The brand panel no longer repeats the logo.
- The brand panel centres the artwork and the tagline as one group on a 30rem measure. The tagline scales between
  the h2 and display-2 steps, so it fits from 1024px up.
- Colour roles in the artwork: Marigold leads; Date Ink, Mist and Paper give rest. Exactly one Pomegranate
  nuqta (the focal dot); three Teal pieces fit together at the foot and lead to the Teal tagline line. The mobile
  strip keeps one of each accent visible at 320px.
- Form: heading and intro grouped, with the form one step below; the column sits slightly above the optical centre.

**Open:**
- **Dark mode.** Nuqta defines no dark palette, so the auth screens stay light whatever the system setting (the
  E2E suite checks this). A dark treatment needs owner-approved values.
- **Mixed direction.** After sign-in the app is still Khatm. If Nuqta is chosen, the identity documents and the
  main tokens change first, then the app.
- **Typography.** The board's Reem Kufi and Tajawal candidates are not used; Readex Pro remains.

**Where:** `packages/tokens/tokens.json` (`candidate`), `tooling/build-tokens.mjs`, `apps/web/src/auth/`
(`AuthLayout.tsx`, `NuqtaMosaic.tsx`, `Auth.module.css`); screenshots in
[`auth-redesign-screens/`](auth-redesign-screens/).

## FD-31: OTP sign-in deferred; auth screens refined meanwhile

**Status:** Owner decision, 2026-12-16. Implemented the same day; awaiting owner review. Arabic copy is a draft that
needs native review.

**Decision (owner):** Do not build the phone → code → account-resolution sign-in until Work Pulse supports it.
CG-011 stays a High contract gap. Its backend requirements are in
[`work-pulse-auth-backend-spec.md`](work-pulse-auth-backend-spec.md), which reuses the existing Work Pulse OTP engine.
Until then, the working sign-in stays as it is, and the screens are refined.

**What changed in 3asb (no change to sign-in behaviour):**
- **Phone field:** the country code and the number are one control with one border, one focus ring and one error
  state. The part in use is tinted Mist.
- **Password step:**
  - "Forgot password?" moves into the password label row, so keyboard order is Change, Forgot password?, password.
  - It opens its own step: the heading "Forgot your password?", a **Not available yet** badge, a plain sentence that
    reset by code doesn't exist yet, whom to ask, and **Back to password**, which keeps the number.
  - That step sends no request and shows no code field.
- **Get Started:**
  - The options come in this order: Join an existing business, My business already added me, Create a new
    business.
  - Each option has a Nuqta-shape icon tile. Its chevron points to the inline end, so it mirrors in Arabic.
  - Create a new business has no link and is marked **Not available yet**.
- **OTP UI prototype:** `/app/prototype/otp`, registered only when `import.meta.env.DEV` is true. A production build
  contains neither the route nor its chunk; its copy strings stay in the message catalog.
  - A dashed Pomegranate banner says it is a prototype, not connected, and that no phone is verified.
  - The six-box code input (`OtpInput`) uses one native field. It supports paste, SMS autofill
    (`one-time-code`) and Arabic-Indic digits.
  - A state switcher previews default, sending, invalid, expired, too many attempts and resend, using the real
    `otp.*` messages.
  - "Verify", resend and the channel buttons only say "Prototype only: nothing was sent or verified."
  - It makes no network request; a unit test asserts this.

**Where:** `apps/web/src/screens/SignInScreen.tsx`, `WelcomeScreen.tsx`, `OtpPrototypeScreen.tsx`,
`apps/web/src/auth/OtpInput.tsx`, `PasswordField.tsx` (`labelAction`), `Auth.module.css`, `router.tsx`;
screenshots in [`auth-redesign-screens/`](auth-redesign-screens/).

---

## FD-32: Serve the 3asb frontend from the root domain

**Status:** Approved (owner). Recorded 2026-12-20, when the owner approved documenting it; the original decision
record was not found, so no earlier approval date is claimed. Implemented in commit `5796773` (branch
`feature/root-domain-routing`), merged into `main` in PR #1 (merge commit `93f6f01`, 2026-12-20). **Supersedes FD-03 for the frontend base path only.**

**Context:**
- FD-03 put the SPA at `/app/*` on the same host as Rails, as the initial deployment.
- Commit `5796773` moves the app to the root of its own origin and names `https://3asb.com/` in its comments.
- The staff API still allows only same-origin browser use: no CORS, the Devise session cookie and a CSRF token
  (FD-00, FD-03).

**Decision:**
- **Frontend base path: `/`.** The `/app` base path is superseded. Page routes sit at the root: `/`, `/sign-in`,
  `/payroll`, and so on.
- **API routes are unchanged.** They stay under `/api` (`/api/v1/...`) on Rails. This decision changes no backend
  route.
- **One origin.** The frontend and the API are served on the same origin, so the cookie session and CSRF work as
  before, with no CORS.

**What the hosting layer must do** (outside this repository; this entry configures nothing):
1. Pass `/api/...` requests to Rails, keeping the browser's `Host`. The SPA fallback must not intercept them.
2. Serve the built files, and answer any other page request that is not a file with the SPA's `index.html`, so a
   refresh or a direct link to a nested route works.
3. Redirect existing `/app/...` URLs to the same path at the root (`/app/sign-in` → `/sign-in`). Without a
   redirect, `/app/...` loads the app, which reads `app` as an unknown section and shows the not-found screen.
4. Cache hashed static assets (`/assets/*`) for a long time, and do not cache `index.html`, so a release is picked
   up on the next load.

**Rationale:** the owner's reasons were not recorded with the decision. What the change itself achieves: the
app's URLs carry no `/app` prefix at the frontend's own domain root, and the same-origin contract the API requires
is kept.

**Consequences:**
- **Code (commit `5796773`):** the router `basepath` and Vite `base` become `/`. Test and e2e paths drop the
  `/app` prefix. The API client is unchanged: it still calls `/api` on the page's own origin.
- **Hosting:** needs the four behaviours above. FD-03's alternatives (a separate subdomain, or Rails serving the
  build) stay rejected for the reasons given there.
- **Rails pages:** FD-03's layout let existing Rails pages keep their paths beside `/app`. On a root-served
  frontend they cannot share the root with it. Where the links to Rails pages (FD-19) point is not decided here.
- **Not decided here:** production DNS, the proxy or CDN product, and its configuration. The final 3asb domain
  and brand question in FD-03 is not reopened by this entry.
