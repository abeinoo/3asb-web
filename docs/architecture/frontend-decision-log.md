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
- Production runs behind Kamal proxy on `workpulse.info`. *(Corrected 2026-12-22, FD-48: Docker Compose behind host Nginx; this app is served from `https://3asb.com`.)*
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

---

## FD-34: Continue with Google (browser cookie session), and the client re-pinned to include it

**Status:** Owner decisions, 2026-12-18. Implemented the same day; awaiting owner review. Real Google sign-in is
not yet tested (see Outstanding). The Arabic copy is a draft that needs native review.

**Context:**
- Work Pulse PR #284 (merge `0237bbfb7e5f8993ec21abd6b9f671ac6cfb6580`) adds Google Sign-In.
  - Google proves who the person is.
  - Work Pulse signs in only an account already linked to that Google `sub`. It never creates an account or links
    one by email.
  - Work Pulse then issues its own cookie session.
  - The endpoints answer 404 until an environment enables them.
- The contract is `docs/api/google-sign-in-integration.md` in Work Pulse.

**Decisions (owner):**
1. FD-04 pin moves to the merge commit. It was re-synced with `tooling/sync-api-client.mjs`; no file was edited.
2. The nonce is requested only after the user chooses Continue with Google, never on page load. The nonce endpoint
   is rate limited per IP (30 per 15 minutes), and a workplace often shares one IP.
3. The option is hidden when `VITE_GOOGLE_CLIENT_ID` is missing or malformed. A 404 from Work Pulse means the
   option is unavailable for the rest of the page's life.
4. Browser sign-in uses `POST /auth/google/session` with the existing CSRF sequence: csrf, session, csrf, `/me`.
   It never uses `/auth/google/tokens`, which is for native apps.
5. 404, 401, 403, 429 and 503 are handled as the contract documents. Every 401 shows one generic message.

**Flow (two presses):**
- The official Google button needs its nonce when it is initialized, and its press happens inside Google's iframe.
  Decision 2 therefore needs a first step.
- First press: a plain 3asb "Continue with Google" button, with no Google branding, loads Google Identity
  Services, then requests a fresh nonce.
- Second press: Google's own rendered button replaces it, and Google's popup handles the account choice.
- Cancel returns to the first step.
- The first step comes back 30 seconds before the nonce expires, so Google never signs an expired nonce.

**Details:**
- GIS (`https://accounts.google.com/gsi/client?hl=<page language>`) loads once per page, only on the first press.
  Without `hl`, Google picks the script's language from the visitor's location.
- The ID token is never decoded, logged or stored. Neither the token nor the nonce goes into a TanStack cache, so
  the flow uses component state instead of `useMutation`. A nonce is sent at most once.
- The new standard error code `service_unavailable` (503) is handled in `@3asb/core`, the message catalogs and
  the retryable set.

**Where:** `apps/web/src/auth/GoogleSignIn.tsx`, `auth/google/gis.ts`, `auth/google/config.ts`,
`api/google.ts`, `screens/SignInScreen.tsx`, `packages/core/src/errors.ts`, the `common` and `shell` catalogs.

**Deployment requirements (not done from here):**
- Set `VITE_GOOGLE_CLIENT_ID` at build time to a web client ID that Work Pulse lists in
  `GOOGLE_SIGN_IN_CLIENT_IDS`.
- In Google Cloud, register the 3asb origin as an authorized JavaScript origin.
- If the 3asb host sends a CSP, it must allow `https://accounts.google.com/gsi/` for `script-src`, `frame-src`,
  `connect-src` and `style-src`.
- `Cross-Origin-Opener-Policy`, if set, must be `same-origin-allow-popups`.

**Outstanding:**
- **Real Google sign-in is untested.** It needs a real client ID, Google Sign-In enabled in a non-production Work
  Pulse, and a Google test account linked to a synthetic user.
- **Local verification against the merged backend: done 2026-12-18.**
  - The owner approved applying migration `20261218100000` to `work_pulse_3asb_e2e` only. It ran through a
    guarded script (target checked on the live connection; `db:migrate` not used).
  - The E2E schema then matched `db/schema.rb` at the merge commit for every object the migration creates.
  - Against Work Pulse main (`0237bbfb`), all 48 Playwright tests passed.
  - A browser check confirmed that the nonce POST passes CSRF and reaches the disabled-feature 404 gate.

## FD-35: Account & security screen, with Google linking and unlinking

**Status:** Owner-approved feature, 2026-12-18. Implemented the same day; awaiting owner review. The Arabic copy is a
draft that needs native review.

**Context:**
- FD-34 added Continue with Google. It signs in only an account already linked to the Google `sub`, and nothing in
  3asb could link one.
- Work Pulse documents linking in `docs/api/google-sign-in-integration.md` §3–4 (pinned commit `0237bbfb`):
  `listMyExternalIdentities`, `linkMyGoogleAccount`, `unlinkMyGoogleAccount`, and the nonce with purpose `link`.

**Decisions:**
1. A signed-in route `/account` ("Account & security"), reached from the header's account area and from the mobile
   menu sheet. It shows the account from `/me` and a Google panel.
2. Linking uses two presses, as FD-34 does, because Google's button needs its nonce before it renders:
   - Step 1: current password, then GIS is loaded, then a link nonce is requested.
   - Step 2: Google's own button. Its credential goes to `POST /me/external_identities/google` together with the
     nonce and password.
   - The step resets 30 seconds before the nonce expires.
3. Unlinking asks for the current password and sends it in the `DELETE` body. The screen says, before asking, that
   other devices stay signed in.
4. The password, the ID token and the nonce are held in component memory for one attempt. They are never logged,
   stored or cached, and the flows use component state, not TanStack mutations.
   - A second Google callback for the same nonce is dropped.
   - The password field is emptied after every attempt.
5. The documented `google.<reason>` details are shown in the user's words. Any other error uses the common catalog.
   - A 404 on the list means Google Sign-In is off on this server, and the panel says so.
   - A 401 ends the session and returns to `/account` after sign-in.
6. Without `VITE_GOOGLE_CLIENT_ID`, linking is not offered, but an existing link can still be removed.

**Contract gap:** CG-001 applies. The identity `data` is untyped in the contract. Only the documented fields are
read, and anything else is treated as a broken contract.

**Where:** `apps/web/src/account/` (`AccountScreen.tsx`, `GoogleConnection.tsx`, `Account.module.css`),
`api/externalIdentities.ts`, `api/google.ts` (`requestGoogleLinkNonce`), `router.tsx`, `screens/AppShell.tsx`, the
`shell` catalogs, and tests in `accountSecurity.test.tsx` and `api/externalIdentities.test.ts`.

**Outstanding:** Real Google linking against a non-production Work Pulse, with a synthetic user, is a manual check.
It is not covered by Playwright.

## FD-36: Sign-in by email code first, Google beside it, password as a deprecated fallback

**Date:** 2026-12-19. **Status:** implemented; merged to `main` 2026-12-20 in PR #4 (merge `0454d99`).
Built against an **unmerged** Work Pulse contract (commit `dde5d6b0`); PR #4 re-pinned the client to the merged backend
(`87b3842d`) before merging. *(Status updated 2026-12-24; was: committed on `feature/auth-modernization`, not merged.)*

**Context:** Work Pulse's authentication modernization (branch `feature/auth-modernization`, base `0237bbfb`,
uncommitted at the time, committed since as `dde5d6b0`; `docs/architecture/authentication_modernization.md`) adds:
- email one-time-code sign-in (`/auth/email_otp`, `…/resend`, `…/session`, `…/tokens`);
- automatic linking of a first Google sign-in;
- explicit account outcomes after a proven address (422 `auth.<outcome>` with `next_steps`).

It also deprecates password login (`Deprecation` header; 403 `auth.password_login_disabled` once switched off).
Email sign-in is off by default.

**Decisions:**
1. **The first step is email and Google.**
   - "Continue with Google" comes first when the build has a client ID, then "or", then the email field.
   - "Use password instead" is a quiet text link below.
   - "New to 3asb?" stays.
2. **Email code** (`EmailCodeStep`):
   - The request answers the same for every well-formed address, and so does the screen: "If {email} can be used to
     sign in, we've sent a 6-digit code".
   - The code field is the existing `OtpInput`: one native input with six boxes, so paste and autofill work, and it
     is always left to right.
   - A complete code is sent at once, and only once.
   - A wrong code clears the field and returns focus to it.
   - Expiry, resend wait and resends left come from `expires_at`, `resend_available_at` and `resends_remaining`. A
     429 `otp.cooldown` replaces the wait with its `Retry-After`. Nothing is hard-coded.
   - The web app uses `/session` (the cookie session; CSRF before, rotated after, then `/me`), never `/tokens`.
3. **Account outcomes** (`AccountOutcomeStep`) for both email and Google:
   - `no_account` offers "Join an existing business" (`/join`) and shows "Create a new business" as not available.
     The Welcome screen's words are reused.
   - `account_pending_activation` links to `/activate` only when `activate_account` is `available: true`.
   - `account_inactive` and `account_unavailable` say whom to ask.
   - An action is offered only when its step is present with `available: true`.
   - No token or session exists for these screens, and nothing is created.
4. **Google** keeps FD-34's flow; only the answers are new.
   - 422 `auth.*` goes to the same outcome screen.
   - 422 `google.email_unverified` and 409 `google.identity_conflict` each have their own message.
   - 401 is now only a token or nonce problem.
   - The messages no longer send people to a password.
   - Linking stays Work Pulse's decision, and no code is asked for.
5. **Password fallback:** unchanged behaviour (phone or email, then password), plus:
   - a "being phased out" notice;
   - a plain message for 403 `auth.password_login_disabled`, which is no longer read as a CSRF refusal.
6. **Email sign-in off:** a 404 from `/auth/email_otp` opens the password fallback for the page's life, with the
   address filled in. No probe is sent on page load.
7. **Steps in the address** (`/sign-in?step=code|outcome|password`), so Back and Forward work:
   - Only the step is in the address. The email, challenge and outcome stay in component memory, never in storage.
   - A step whose state is gone (a reload, or Forward after Back) shows the first step and tidies the address.
   - The spent code step is replaced by the outcome step in history.
   - Two router changes support this: `RootLayout` moves focus on a change of *path* only, so the step's own heading
     gets focus; and `redirectIfSignedIn` skips `cause: "stay"`, so a step change does not call `/me`.
8. **API client:** first synced from a scratch snapshot (`d96baa38…`) while the Work Pulse feature was uncommitted.
   - 2026-12-20: re-synced with `tooling/sync-api-client.mjs` from the real Work Pulse commit
     `dde5d6b097beff619ae8f99c006d1589b0ff571b` (branch `feature/auth-modernization`, pushed, not merged). The
     vendored files are byte-identical to the snapshot's; only `SOURCE.json`'s commit changed.
   - Re-sync again if that branch changes before it merges.
   - The schema diff against `0237bbfb` only adds things; the only removals are description text.

**Contract gap:** CG-012. `next_steps` is prose only, so it is read defensively in `packages/core/src/envelope.ts`.

**Where:**
- `apps/web/src/screens/SignInScreen.tsx`
- `apps/web/src/auth/`: `EmailCodeStep.tsx`, `AccountOutcomeStep.tsx`, `accountOutcome.ts`, `GoogleSignIn.tsx`,
  `OtpInput.tsx` (`inputRef`), and `Auth.module.css`
- `apps/web/src/api/`: `emailSignIn.ts`, and `onboarding.ts` (`expiresAt`, `resendsRemaining`, `deliveryFailed`)
- `apps/web/src/session/redirect.ts`, `apps/web/src/router.tsx`
- `packages/core` (`ApiNextStep`), the `shell` catalogs, and the `common` catalog for `service_unavailable`
- Tests: `emailSignIn.test.tsx`, `googleSignIn.test.tsx`, `auth.test.tsx`, `onboarding.test.tsx`, and the e2e specs

**Outstanding:**
- Real email delivery has not been tested. It needs all of the following, each the owner's decision:
  - `email_otp: true` for development;
  - a live email channel (the fake adapter is live only in the test environment), with a local-only delivery method;
  - Active Record encryption keys;
  - migration `20261219100000` on `work_pulse_3asb_e2e`.
- Real Google first-sign-in linking has not been tested.
- Arabic copy is a draft that needs native review.

## FD-37: Sign-in opens on the mobile number; email and Google are alternatives below it

**Date:** 2026-12-19. **Status:** built; merged to `main` 2026-12-20 in PR #4 (merge `0454d99`). **Supersedes** FD-36's screen order, not its flows.
*(Status updated 2026-12-24; was: committed on `feature/auth-modernization`, not merged.)*

**Decision.** The owner asked for mobile-first sign-in:
1. `/sign-in` (no `?step`) shows the mobile number with its country selector, then the primary **Continue**.
2. Below that is "or", then two secondary (`quiet`) buttons, one under the other: **Continue with email** and
   **Continue with Google**. The latter appears only when the build has a client ID. Either one is enough on its own.
3. **Continue** keeps the existing number-then-password flow. Work Pulse has no mobile code sign-in, so none was invented.
4. **Continue with email** opens `?step=email`, the FD-36 email-code flow, unchanged. Its submit button now reads
   "Continue", so the label is not repeated.
5. Google sits only on the first screen and keeps FD-34/FD-36 behaviour. After a Google account outcome,
   "Back to sign in" returns to the first screen.
6. A password with an email address stays reachable: email step → "Use password instead" → `?step=password`.
   The email step also offers "Use mobile number instead".
7. If Work Pulse answers 404 to the code request, this page sends "Continue with email" straight to the password
   fallback, with the explanation.

**Details:**
- `SIGN_IN_STEPS` gains `email`.
- A reload of `?step=code` without a challenge tidies to `?step=email`. A reload of `?step=outcome` without its
  state tidies to the first screen.
- `?reason` notices show on the first screen.
- The "being phased out" notice is no longer shown on the mobile path, which is now the primary way in. It still
  shows on the password fallback that is reached from email.
- No new copy: every label reuses an existing key.

**Where:**
- `apps/web/src/screens/SignInScreen.tsx`
- `apps/web/src/session/redirect.ts`
- `apps/web/src/auth/Auth.module.css` (`.alternatives`, and `.fallback` wraps)
- Tests: `auth`, `emailSignIn`, `googleSignIn` and `onboarding`, plus the e2e `support.ts`, `auth.spec.ts` and
  `onboarding.spec.ts`

**Amendment (2026-12-19, owner request).** The email step no longer links to the password ("Use password instead"
was removed). The password-with-email fallback is unchanged and still opens at `?step=password`, and still opens
automatically when Work Pulse answers 404 to the code request. No screen now links to it while email sign-in is on.

**Amendment 2 (2026-12-19, owner request).** Both entry screens now follow one pattern: a primary Continue for
the current method, "or", then two full-width secondary buttons stacked vertically (`SignInAlternatives` in
`SignInScreen.tsx`). On the mobile screen these are Continue with email and Google; on the email step, Continue
with mobile number (new key `signIn.withPhone`, Arabic draft) and Google. They replace the email step's "Use
mobile number instead" link. Google's flow is unchanged and starts from either screen. A Google account outcome
returns to the mobile screen. An email typed before switching to the mobile number is kept for coming back.

## FD-38: Continue with Google in one press, by OpenID Connect redirect

**Date:** 2026-12-19. **Status:** built; merged to `main` 2026-12-20 in PR #4 (merge `0454d99`); not yet tried
with real Google. *(Status updated 2026-12-24; was: committed on `feature/auth-modernization`, not merged.)*
**Replaces** FD-34's two-press
sign-in flow. FD-34's backend contract is unchanged, and Account & security linking (FD-35) still uses Google
Identity Services.

**Root cause of the two presses.** Google Identity Services fixes the nonce when its button is initialized, and only
a press on Google's own button (an iframe) opens the account chooser for an ID token. `prompt()` (One Tap) is not
a chooser: it shows nothing when the person is not signed in to Google or has dismissed it recently. So 3asb's button
fetched the nonce, then showed Google's button: a second press.

**Decision (owner's choice among three options).** The 3asb button starts a standard OpenID Connect redirect:
1. The press calls `POST /auth/google/nonce` (purpose `sign_in`, CSRF as before). It saves `{state, nonce, expiresAt,
   redirect}` in `sessionStorage` (this tab only), with a random 128-bit `state`. It then sends the page to
   `https://accounts.google.com/o/oauth2/v2/auth` with `response_type=id_token`, `scope=openid email profile`, the
   nonce and state, `prompt=select_account`, `hl=<locale>` and `redirect_uri=<origin>/sign-in`.
2. Google returns to `/sign-in#id_token=…&state=…`. `GoogleSignIn` reads the fragment once and removes the saved state
   (single use). It replaces the address straight away, so the token leaves the URL and history, keeping the
   in-app redirect. It then posts `{id_token, nonce}` to the same `POST /auth/google/session`.
3. The answer is handled as before: a session, an account outcome (FD-36), or a refusal message.
   - `access_denied` (chooser closed) returns quietly to the button.
   - A state mismatch, missing saved state, other Google error, or a replayed answer: "We couldn't confirm", and
     nothing is sent.
   - A nonce that expired while the person was at Google: the expiry notice, and nothing is sent.
   - A page restored from the back-forward cache resets the button.

**Security notes:**
- The ID token is never stored, logged or decoded. It lives in memory until posted, and the fragment is never sent
  to a server.
- `sessionStorage` holds only the state, the nonce and the redirect, which is re-checked with `safeRedirect`.
- Work Pulse still verifies issuer, audience, expiry and nonce, and enforces single use (`id_token_verifier.rb`,
  `Nonces`).
- Nothing loads from Google before the press, so the nonce rate limit is spent only on a press.

**Backend:** none needed. A redirect-flow ID token carries the same claims Work Pulse checks.

**Google Cloud (owner):** every origin's `<origin>/sign-in` must be an **Authorized redirect URI** of the web
client, for example:
- `http://localhost:5173/sign-in`
- `http://localhost:5174/sign-in`
- `https://3asb.com/sign-in`

Until then, Google shows `redirect_uri_mismatch` on its own page. Sign-in no longer needs
`https://accounts.google.com/gsi/` in a CSP. Account linking still does.

**Where:**
- `apps/web/src/auth/google/redirect.ts` (new)
- `apps/web/src/auth/GoogleSignIn.tsx`
- `apps/web/src/auth/Auth.module.css` (the old in-between screen's styles removed)
- `shell` catalogs: `google.chooseAccount` and `google.cancel` removed
- `apps/web/src/googleSignIn.test.tsx` (rewritten, 41 tests)

## FD-39: Account & security page removed

**Date:** 2026-12-19. **Status:** built; merged to `main` 2026-12-20 in PR #4 (merge `0454d99`). *(Status updated
2026-12-24; was: committed on `feature/auth-modernization`, not merged.)* **Removes**
FD-35's page; the work is kept in git history only
if it was ever committed (it was not), so a copy of the pre-removal working tree was taken outside the repository.

**Decision (owner request).** The signed-in app no longer has an Account & security page, or a link to it in the
header or the mobile menu. `/account` is no longer a route; it now reads as an unknown section. Nothing replaces it.

**Removed, because only the page used them:**
- `src/account/`: `AccountScreen.tsx`, `GoogleConnection.tsx`, `Account.module.css`
- `src/api/externalIdentities.ts` and its test
- `requestGoogleLinkNonce` in `src/api/google.ts`
- `src/auth/google/gis.ts` and its test: Google Identity Services was used only by the page since FD-38
- The fake backend's link and unlink endpoints
- The `accountRoute` in `router.tsx`
- The header link and its `.accountLink` style; the header is back to its committed form
- 42 `account.*` keys in each `shell` catalog
- `accountSecurity.test.tsx`

**Unchanged:**
- Continue with Google (FD-38) and email-code sign-in
- Sessions and sign-out
- Work Pulse's automatic linking on first Google sign-in
- The backend's external-identity endpoints, which are not touched and are simply no longer called by 3asb

## FD-40: Production builds use the production Google client (fix for `redirect_uri_mismatch`)

**Date:** 2026-12-21. **Status:** merged to `main` 2026-12-21 in PR #5 (merge `c20502f`). Real Google sign-in on
https://3asb.com is still to be confirmed after a deploy. *(Status updated 2026-12-24; was: pre-merge, implemented on
`fix/google-sign-in-production-client-id` and awaiting owner review; not merged, not deployed.)*

**Symptom.** On https://3asb.com, Continue with Google ended on Google's page with `Error 400: redirect_uri_mismatch`
for `https://3asb.com/sign-in`, although that URI is an authorized redirect URI of the production web client
(`914158317178-hv85hs1q…`).

**Root cause.** The live bundle (`/assets/index-JBh8BT99.js`, checked 2026-12-21) carried the **development**
client ID `914158317178-rabvup69…`, not the production one.
- The production bundle is built on a developer machine (`npm run web:build`), and Vite also loads the
  gitignored `apps/web/.env.local` in production mode. That file holds the development client ID.
- Google checks `redirect_uri` against the redirect URIs of the client named in `client_id`. The
  development client does not list `https://3asb.com/sign-in`, so Google refused before any sign-in.
- Had Google let it through, Work Pulse would have refused the token anyway (401). Its audience would be the
  development client, which production's `GOOGLE_SIGN_IN_CLIENT_IDS` does not list.
- The FD-38 flow itself was not at fault. Its `redirect_uri` (`<origin>/sign-in`) is exactly the registered one.

**Decision.**
1. `apps/web/.env.production` holds the production client ID and is meant to be tracked in git; `.gitignore` has
   an exception for it (`!apps/web/.env.production`). Its one setting is
   `VITE_GOOGLE_CLIENT_ID=914158317178-hv85hs1q0mu4qkng9o7vsocree2u0fe3.apps.googleusercontent.com`.
   Vite gives it precedence over `.env.local` for `vite build`, and the dev server (mode `development`) does
   not read it. Checked with Vite's `loadEnv`: development resolves the development client and production the
   production client. A fresh build's `dist` contains only the production client ID.
2. A client ID is a public identifier, sent to Google in every sign-in URL. No client secret exists for this
   flow, and none may be put in a `VITE_` variable.
3. The flow stays the FD-38 OpenID Connect redirect (`response_type=id_token` with the Work Pulse nonce). Google
   Identity Services was re-evaluated against Google's documentation and still cannot meet the contract with one
   press:
   - `initialize({ nonce })` fixes the nonce before Google's button renders, and only a press on that button
     opens the chooser for an ID token. Rendering it on page load would spend the rate-limited nonce on every
     visit (FD-34 decision 2), and fetching the nonce on the press means a second press (FD-34).
   - `prompt()` (One Tap or FedCM) may show nothing: no Google session, the person dismissed it, or a browser
     setting. That makes it unfit as the only way in.
   - GIS `ux_mode: "redirect"` POSTs the credential to a server `login_uri`. That is a backend contract
     change, and out of scope.
   - Google still documents the `id_token` response type for its OpenID Connect endpoint. Its "legacy"
     warning covers access tokens from the OAuth implicit grant. Here the token is an ID token, bound to the
     Work Pulse nonce and audience and verified by Work Pulse, and it leaves the address at once.
4. If Google ever retires the `id_token` response type, the replacement is the authorization-code flow with
   PKCE. It needs a Work Pulse token-exchange endpoint and a client secret on the server, so it is a backend
   change.
5. `deploy-3asb.sh` checks the build before anything leaves this machine. The guard sits between the
   `BEGIN google-client-id-guard` and `END google-client-id-guard` markers, and the script calls it right after
   `npm run web:build` and the build-output check:
   - It searches every file of `apps/web/dist`: `index.html` and every asset, not one bundle.
   - It requires the production client ID (`914158317178-hv85hs1q0mu4qkng9o7vsocree2u0fe3`).
   - It rejects the development client ID (prefix `914158317178-rabvup69`).
   - It also fails when `assets/` is missing or empty, or when a file cannot be read. Only grep's clean exit
     codes count: 0 for found, 1 for not found.
   - On any failure the script exits before the first remote step (`ssh … mkdir`). Nothing is uploaded, no
     release is created, and the live release is not switched.
   - It catches values that take precedence over `.env.production` (an exported `VITE_GOOGLE_CLIENT_ID` or an
     `.env.production.local`) unless they hold the production ID.
   - The script holds its own copy of the production ID on purpose: it is a second source, not a reading of the
     file it checks. If the production client ever changes, update both, or deploys stop.

**Google Cloud (owner, unchanged).** Each client lists the redirect URIs of the origins that use it:
- the production client: `https://3asb.com/sign-in`
- the development client: `http://localhost:5173/sign-in` and `http://localhost:5174/sign-in`

**Where:**
- `apps/web/.env.production` (new)
- `.gitignore`
- `apps/web/src/auth/google/config.ts` (comment only)
- `apps/web/src/googleSignIn.test.tsx` (three nonce tests: a nonce Work Pulse never issued, a saved round trip with
  no nonce, a nonce already used on the server)
- `deploy-3asb.sh` (the client ID guard)

## FD-41: The deploy script deploys only clean `origin/main` and checks the live release byte for byte

**Date:** 2026-12-21. **Status:** merged to `main` 2026-12-21 in PR #6 (merge `7842185`); follows FD-40 (PR #5, merged
as `c20502f`). *(Status updated 2026-12-24; was: implemented on `fix/deploy-script-safety`, pre-merge.)*

**Context.** The FD-40 audit found two risks in `deploy-3asb.sh`:
- It built whatever was checked out, including uncommitted changes and any branch, and only printed a warning.
- After switching the release it checked only that `/` answered HTTP 200, which an old or broken release also does.

**Decision (owner-authorized as part of the FD-40 deployment).**
1. **Source check, before the prompt and the build** (block `deploy-source-check`). The deploy stops unless all of
   these hold:
   - after `git fetch origin main`, `HEAD` is exactly `origin/main`, on the branch or detached;
   - `git status --porcelain --untracked-files=all` is empty;
   - `apps/web/.env.production.local` does not exist;
   - no `VITE_*` variable is exported. Only the names are printed, never the values.

   With local work in the usual checkout, deploy from a separate worktree; the script's header shows how. The
   FD-40 client ID guard is unchanged, and still runs after the build and before any upload.
2. **Live check, after the release switch** (block `live-release-check`). The live site must serve this build's
   `index.html` and every file in `assets/`, byte for byte, and `/sign-in` must answer 200. The check runs up to
   three times, five seconds apart. If it still fails, the existing rollback restores the previous release.

**Tests.** `tooling/deploy-script.test.mjs` runs in `npm test`, so CI runs it too. It cuts each block out of the
script and runs it in bash against fixtures: local bare git repositories, and an HTTP server on 127.0.0.1. It also
checks the order in the script: source check, build, client ID guard, first remote step, upload, live check, then
rollback. Nothing in it reaches the server, GitHub or Google.

**Where:** `deploy-3asb.sh`, `tooling/deploy-script.test.mjs` (new).

**Correction, 2026-12-21: the server-side asset check.** The first deploy of `7842185` stopped on the server before
`current` was switched, with `Missing referenced asset: "/assets/favicon-…svg`.
- The check, part of the script before FD-41, read `asset="${ref#*=}"` on `href="/assets/…`. That left the opening
  quote, so it reported every release as broken. Earlier attempts left unused release folders the same way.
- It now reads `asset="${ref#*=\"}"`, inside a `remote-asset-check` block.
- Tests run that block against a release folder: every asset present passes; a missing or empty referenced asset,
  or a missing `index.html`, stops the deploy. The old line failed the valid case.

## FD-42: Production builds publish no source maps

**Date:** 2026-12-21. **Status:** merged to `main` 2026-12-21 in PR #8 (merge `fbbc47e`; owner-approved). *(Status
updated 2026-12-24; was: implemented on `fix/disable-production-sourcemaps`, pre-merge.)*

**Context.**
- `main` had `build.sourcemap: true`, so `npm run web:build` emitted a `.map` file for every chunk, about 2.8 MB
  for the main bundle, carrying the full frontend source.
- The releases served so far were built from the owner's checkout, which had an uncommitted `sourcemap: false`.
- Once FD-41 required deploys from clean `origin/main`, the first such build would have started publishing the
  source.

**Decision.** `apps/web/vite.config.ts` sets `sourcemap: false`. This is the owner's change, committed as is.

**Test.** `tooling/web-build.test.mjs` runs a real production build with the app's Vite config into a temporary
folder. It fails on any `.map` file or `sourceMappingURL` comment. It failed with `sourcemap: true` and passes with
`false`.

**Trade-off.** Production stack traces point into minified code. If maps are needed later, they should go to an
error-reporting service, not be served publicly.

**Where:** `apps/web/vite.config.ts`, `tooling/web-build.test.mjs` (new).

## FD-43: One-time-code status: poll while the code is on its way, show only the server's expiry

**Date:** 2026-12-21. **Status:** merged to `main` 2026-12-21 in PR #9 (merge `7615fea`); real-Rails E2E coverage
added in PR #10 (merge `a63740f`). *(Status updated 2026-12-24; was: implemented on `feature/otp-status-polling`,
pre-merge.)*

**Context.**
- Work Pulse PR #292 (merge `6f79bde6`) added four read-only status operations: `getActivationChallengeStatus`,
  `getRegistrationChallengeStatus`, `getContactVerificationChallengeStatus` and `getContactChangeChallengeStatus`.
- A WhatsApp code is valid for 10 minutes. When WhatsApp fails late, Work Pulse replaces it with an SMS code valid
  for 5 minutes, on the same challenge and token. `expires_at` therefore changes, and is `null` while no code is
  usable.
- The client contract is in Work Pulse `docs/architecture/otp_channel_fallback.md` ("Client integration") and on
  `OtpChallengeData` / `OtpStatus` in `docs/api/openapi.yaml`.

**Decision.**
- `packages/api` is re-pinned to `6f79bde6`. The four operations are typed and called only through it.
- The challenge token goes in the POST body only, never in a URL, a log or storage.
- `CodeStep` takes an optional `fetchStatus`. With it, `auth/challengePolling.ts` polls:
  - every 5 s while `delivery_state` is `queued` or `submitted`, for at most 2 minutes;
  - one request at a time, each next request scheduled only after the previous answer;
  - stopping at `delivered` or `failed`, when a code is submitted, or when the step unmounts or a resend replaces
    the challenge (the timer is cleared and the request in flight aborted).
- Errors:
  - `otp.not_found`, `otp.locked` and `otp.expired` end the challenge: polling stops and the step offers
    "Start again". It never starts a new challenge by itself.
  - Other failures (offline, 429, 5xx) retry at the same pace; three in a row stop polling and say so.
- Expiry:
  - The displayed expiry is always the latest answer's `expires_at` (start, resend or status). It is never extended
    or recomputed.
  - `null` shows "Your code is on its way" and no countdown.
  - Past expiry, the step says the code expired and offers a resend once `resend_available_at` allows it. The
    resend answer becomes the new state.
- Delivery: progress is shown per channel. A WhatsApp → SMS fallback is stated. `failed` asks for a new code.
- Flows:
  - Registration (join) polls.
  - Activation does not poll, because its status never discloses progress and never changes between sends. Its
    code step still counts down from the server's account-independent expiry.
  - The contact-verification and contact-change status calls (`api/contactOtp.ts`) are ready and tested, but no
    screen exists yet. The capability matrix keeps those flows "Later", behind `features.otp`.

**Copy.** Eight new strings, English and Arabic (`auth.expiresIn`, `auth.delivery.*`). The Arabic is a draft for
native review.

**Tests.**
- `auth/challengePolling.test.ts` (fake timers): interval, 2-minute cap, no overlap, abort on stop, terminal
  errors, consecutive-failure limit.
- `otpStatus.test.tsx`:
  - the four operations: body, CSRF, session, no token in any URL;
  - the registration step: fallback with a shorter replacement expiry, null-expiry waiting, expiry, terminal
    errors, stop on submit and on unmount, unreachable, resend cooldown and the new token, Arabic RTL;
  - activation never polls.

**Not covered here.** The Playwright suite needs a local Work Pulse running `6f79bde6` or later. Status polling
against a real Rails server is still to be added there.

**Where:** `packages/api` (re-pin), `apps/web/src/api/onboarding.ts`, `apps/web/src/api/contactOtp.ts` (new),
`apps/web/src/auth/challengePolling.ts` (new), `apps/web/src/auth/CodeStep.tsx`, `apps/web/src/screens/JoinScreen.tsx`,
`packages/i18n/catalogs/{en,ar}/shell.json`.

## FD-44: Phone sign-in will be by one-time code only, with no password step

**Date:** 2026-12-21. **Status:** Approved (owner decision). Implemented by FD-46, merged to `main` 2026-12-22 in PR #12
(merge `a92cc68`), after Work Pulse added the API (PRs #293–#297 and #299, merged 2026-12-22). The five related decisions were
approved the same day (FD-45). Refines the target of FD-31. *(Status updated 2026-12-24; was: **Not implemented.** Five
related decisions are still open (CG-011). FD-31's rule to build nothing until Work Pulse supports it still holds.)*

**Decision (owner).** Phone number → one-time code → signed in, with no password screen or password step.
- **3asb Web:** once implementation is approved, the normal sign-in screen's phone path uses the code only. It
  replaces the number-then-password step of FD-37 (point 3) for that path.
- **Work Pulse API:** a correct code for a dedicated phone `sign_in` challenge signs the person in directly.
- **Future mobile API:** may reuse the same contract and rules, with the token response.
- **Rejected:** the password-after-code proposal (`next: "password"`, `sign_in_token`,
  `POST /api/v1/auth/sign_in/complete`) in the 2026-12-16 version of
  [`work-pulse-auth-backend-spec.md`](work-pulse-auth-backend-spec.md).

**Unchanged:**
- email code sign-in (FD-36);
- Continue with Google (FD-34, FD-38);
- the password endpoints, their deprecation policy and existing clients, including the existing mobile app.

**Still open** (recommendations in CG-011, none approved):
1. unknown numbers: real send or decoy;
2. which trust states may sign in beyond "never `unverified`", and the `legacy` upgrade;
3. global switch and per-business overrides;
4. E.164 normalization and duplicate numbers;
5. fake delivery for isolated E2E tests.

> **Update, same day:** all five were approved by the owner on 2026-12-21 (CG-011-D1…D5). See FD-45.

**Where:** [CG-011](../backend-bugs/CG-011-no-api-for-phone-first-otp-sign-in.md) ("Owner decision 2026-12-21") and
[`work-pulse-auth-backend-spec.md`](work-pulse-auth-backend-spec.md) §1.1, §3, §9. Documentation only. No code changed.

## FD-45: Phone sign-in decisions CG-011-D1 to D5 approved; frontend consequences

**Date:** 2026-12-21. **Status:** Approved (owner decision). Implemented by FD-46, merged to `main` 2026-12-22 in PR #12
(merge `a92cc68`); D1 and D2 superseded by FD-47 (see the update below). Completes FD-44. *(Status updated 2026-12-24;
was: **Not implemented.** FD-31's rule (build nothing until Work Pulse supports it) still holds.)*

**Decision (owner).** The five CG-011 decisions are approved. Binding text:
[CG-011](../backend-bugs/CG-011-no-api-for-phone-first-otp-sign-in.md), "Final owner decisions 2026-12-21".
- **D1:** decoys for unknown and ineligible numbers. A generic answer, no delivery, and no delivery status.
- **D2:** `legacy` and `verified` phones are eligible, `unverified` is not. There is no promotion on sign-in.
  *(Superseded 2026-12-22: FD-47 and the final flow; both sign in and are made `verified`.)*
- **D3:** a global switch, off by default, with per-business overrides. A turned-off business behaves like an
  unknown number.
- **D4:** complete E.164 only. Shared numbers are refused generically.
- **D5:** E2E with Rails in `test` and fake adapters. Codes are read through a test-only mechanism outside the
  application API, never through application endpoints, browser responses or logs.

**Consequences for 3asb Web, once implementation is approved:**
- The flow is phone number → code → signed in, with no password screen before or after the code. The phone path's
  number-then-password step (FD-37, point 3) is replaced. Email code (FD-36) and Google (FD-34, FD-38) are unchanged.
- After the start, the code step shows only a generic message that a code was sent if the number is registered. It
  never says "delivered", "failed" or "sent by SMS instead", and it does not poll delivery status for this flow. The
  FD-43 polling serves the other flows, whose status is not masked. The resend cooldown and expiry come only from the
  server's answers.
- The phone field sends a complete E.164 number (country code included). The field's existing country selector
  provides it.
- The frontend never shows that a number is unknown, shared, unverified, ineligible or in a turned-off business. It
  has no way to know, and never guesses.
- Phone sign-in E2E runs against Rails in `test` (D5). The browser test receives codes only from the test runner's
  test-only mechanism.

**Where:** CG-011 and [`work-pulse-auth-backend-spec.md`](work-pulse-auth-backend-spec.md) §3.2, §3.3, §7, §10.
Documentation only. No code changed.

> **Update 2026-12-22:** D1 and D2 are superseded by the owner's "phone first, account after" decision (FD-47). Every
> deliverable number now gets a real code. `unverified` numbers sign in and become `verified`. After a valid code
> the account outcome is shown. D3–D5 and the "nothing revealed before a valid code" consequences above stand.

## FD-46: Phone one-time-code sign-in and the phone realm lifecycle

**Date:** 2026-12-22. **Status:** merged to `main` 2026-12-22 in PR #12 (merge `a92cc68`). Implements the owner's
phone sign-in decisions (CG-011-D1…D5; recorded as FD-44 and FD-45, now on `main`). *(Status updated 2026-12-24; was:
implemented on `feature/phone-otp-sign-in`, pre-merge; FD-44 and FD-45 in the owner's pending documentation change, not
yet on `main`.)* Work Pulse side: `docs/architecture/phone_otp_sign_in.md` §8.11 (merged #295–#298, `main` `c403091f`;
**not deployed; off on every server**).

**Contract (from the merged Rails code, re-pinned client `c403091f`).**

| Step | Call | 3asb |
|---|---|---|
| Start | `POST /api/v1/auth/phone_otp {phone}` (E.164) → `202` challenge | No `X-CSRF-Token`, no `/auth/csrf`, no realm header (D-3: the browser's `Origin` is checked) |
| Resend | `POST …/phone_otp/resend {challenge_token}` | Cooldown and expiry from the answer only |
| Verify | `POST …/phone_otp/session {challenge_token, otp_code}` → `200 {user, csrf_token}` + `HttpOnly`, `SameSite=Strict` phone cookie | Then the realm (below) |
| Write token | `GET …/phone_otp/csrf` | Only inside the realm, when none is held |
| Sign out | `DELETE …/phone_otp/session` with the phone token | Never `/auth/logout` |
| Not offered | `404` on start | See "Fallback" |

**Decisions.**
1. **Flow.** Number → code → signed in. No password field, no delivery state, no polling (FD-43 polling is not used),
   no account outcome: a wrong code and a number that cannot sign in read the same ("That code isn't right").
2. **Realm lifecycle** (`api/authRealm.ts`, `api/phoneSignIn.ts`, `api/session.ts`):
   - `enterPhone()` only after `POST phone_otp/session` succeeded, before `/me` is read; never on a wrong code, `403`,
     `404` or a decoy;
   - `leave()` on phone sign-out (after the `DELETE` succeeded) and before `/me` on every other sign-in: password, email
     code, Google, activation;
   - **never** `leave()` on `401 auth.api_session_ended`: the app shows sign-in with the realm kept, so the next request
     still cannot be answered as an HTML session left in the browser;
   - the realm is stored in `localStorage` (`3asb.authRealm = api_cookie`) and survives a restart, when the session
     cookie does not; if storage refuses the write, it holds in memory for the page.
3. **CSRF.** One held token with its kind: the Rails token outside the realm, the phone token inside. Sign-in calls of
   other methods always use the Rails token; phone sign-in calls use none.
4. **Shell.** The account area says "Mobile sign-in" while `/me` reports `session.realm = "api_cookie"`.
5. **Temporary password fallback (owner-approved 2026-12-22, with conditions).** While Work Pulse answers `404` to the
   code request (phone sign-in not offered, as on every server today), Continue on the number goes to the existing
   number-then-password step (FD-37 point 3). Every number gets the same one request and the same answer.
   - It is **only** a backward-compatibility measure during rollout, never a permanent authentication path.
   - Only a `404` leads to it. Any other answer (unavailable channel, rate limit, server error, wrong code) shows its
     error and never a password field.
   - It lasts for the page only (memory); the next load asks for a code again.
   - Once Work Pulse offers phone sign-in, the phone path is code only (FD-44). The fallback and its `off` callback
     are then removed (`SignInScreen.tsx`, marked TEMPORARY).
   - Tests: `phoneSignIn.test.tsx`, "the temporary password fallback"; `auth.test.tsx` (the 404 case).
6. **Secrets.** The code is never in the URL, storage, the query cache or the console (tests check each). The app has
   no analytics or error-reporting service to leak it to.

**Tests.** Unit: `src/phoneSignIn.test.tsx` (25), `src/api/authRealm.test.ts`, `src/googleSignIn.test.tsx`,
`src/auth.test.tsx` (fake Work Pulse, `src/test/backend.ts`). Real Rails: `e2e/phone-sign-in.spec.ts` (Playwright
project `phone`; README "Phone sign-in").

**Where:** `apps/web/src/api/{client,phoneSignIn,session,emailSignIn,google,onboarding}.ts`,
`apps/web/src/auth/PhoneCodeStep.tsx` (new), `apps/web/src/screens/{SignInScreen,AppShell}.tsx`, `apps/web/src/router.tsx`,
`apps/web/src/session/redirect.ts`, `packages/i18n/catalogs/{en,ar}/shell.json`, `packages/api` (re-pin).

## FD-47: Phone first, account after: account outcomes after a valid phone code

**Date:** 2026-12-22. **Status:** approved (owner decision 2026-12-22); merged to `main` 2026-12-22 in PR #12 (merge
`a92cc68`). Work Pulse side: `docs/architecture/phone_otp_sign_in.md` §2.12 and §5.1 (PR #299, merged 2026-12-22 as
`d2864926`; not deployed and off everywhere when this entry was written). Supersedes CG-011-D1 and D2 (see the FD-45
update); FD-46 stands. *(Status updated 2026-12-24; was: implemented on `feature/phone-otp-sign-in` (PR #12),
pre-merge; Work Pulse PR #299 not merged, not deployed, off everywhere.)*

**Decision (owner).** The user enters a mobile number and receives a code whether or not the number has an account.
Only after a valid code:
- **Existing, eligible account:** signed in (the phone session, FD-46). Work Pulse makes an `unverified` number `verified`.
- **No account:** two choices.
  - **Join an existing business** goes to `/join`: invite link, then registration request, then review. It is the same
    flow as after an email code.
  - **Create a new business** is shown as **Not available yet**: Work Pulse offers no self-service creation
    (`create_workspace`, `available: false`).
- **Other accounts** (inactive, pending activation, shared number, business turned off or inactive): the same outcome
  screens as for email, without the reason.

**Frontend:**
1. **The number step and the code step are the same for every number.**
   - "If {phone} can receive codes, we've sent a 6-digit code to it." The wording depends on the number only, never
     on an account.
   - No delivery state is shown.
   - A wrong code reads the same for every number.
2. **After a valid code that signs nobody in,** Work Pulse answers the email contract (422 `auth.<outcome>` with
   `next_steps`). `PhoneCodeStep` hands it to the existing `AccountOutcomeStep` (`via: { kind: "phone" }`), which:
   - replaces the spent code step, so Back does not return to it;
   - offers only the steps Work Pulse marks available.
3. **The realm (FD-46) is entered only after a session exists.**
   - An outcome enters no realm, creates no session and calls no `/me`.
   - Nothing is created or linked locally.
   - Join and Create are links and labels only.
4. **The temporary 404 fallback (FD-46 point 5) is unchanged.** It applies only while Work Pulse answers 404 to the
   code request.

**Open (owner):**
- Work Pulse N1–N7 (§2.12), among them N5 (workspace creation) and N6 (joining without a second code).
- 3asb: whether "Use a different mobile number" should keep the typed number. It doesn't today: the first screen starts empty.

**Tests:** `src/phoneSignIn.test.tsx`, "phone sign-in: after a valid code (FD-47)", and the wrong-code parity test. The
fake Work Pulse (`src/test/backend.ts`) answers every number with a real code and the outcome after a valid one.

**Where:** `apps/web/src/auth/{PhoneCodeStep,AccountOutcomeStep}.tsx`, `apps/web/src/screens/SignInScreen.tsx`,
`apps/web/src/api/phoneSignIn.ts`, `packages/i18n/catalogs/{en,ar}/shell.json`, `apps/web/src/test/backend.ts`.

---

## FD-48: Canonical origin `https://3asb.com`

**Date:** 2026-12-22. **Status:** owner-approved; implemented in Work Pulse (`config/phone_sign_in.yml`) and recorded
here; not deployed.

**Decision.** The official web origin of 3asb, including phone sign-in, is `https://3asb.com` (Work Pulse
`phone_otp_sign_in.md` §2.13). `https://www.3asb.com` and plain HTTP are redirected to it by the operator (proposal in
Work Pulse `docs/operations/canonical_origin_3asb.md`, not applied). `https://workpulse.info` is Work Pulse's backend
host (`APP_HOST`): Rails pages and the links in emails.

**Why.** The production readiness audit found that this app is served at `https://3asb.com`, while Work Pulse trusted only
`https://workpulse.info` for the phone sign-in cookie. Every phone request from the real app would have been refused
(`403 api.phone_cookie_origin_refused`).

**What this app does (unchanged).** It calls `/api` on its own origin (`window.location.origin`, FD-32); it never sets
`Origin` and never names a backend host, so the browser sends `Origin: https://3asb.com`. The temporary 404 → password
fallback (FD-46 point 5) is unchanged; a `403` (refused origin), `422`, `429`, `500` or `503` from the code request shows
an error and never the password.

**Tests:** `src/phoneSignIn.test.tsx`, "is not reached by other failures of the code request" (now with 403 and 503).

## FD-49: A refused phone code request is not "your session changed"

**Date:** 2026-12-23. **Status:** implemented (this branch); not deployed. Tracks
[CG-013](../backend-bugs/CG-013-phone-sign-in-origin-refusal-undistinguishable.md).

**Problem.** Work Pulse answers the phone code request (`POST /api/v1/auth/phone_otp`) with `403 forbidden` when it
refuses the request itself: an `Origin` it does not trust (local `http://localhost:5173` against the development
default `http://localhost:3000`; production before Work Pulse PR #300) or Fetch Metadata. The start uses no Rails
session and no CSRF token, yet the sign-in screen showed "Your session changed in another tab or window. Sign in
again." for it. The body has no reason (`details: []`); the reason is only in Work Pulse's log
(`api.phone_cookie_origin_refused`).

**Decision.**
- A `403` on the phone **start** shows "Sign-in by code isn't available here right now." with the reference (key
  `phoneCode.unavailableHere`; Arabic "تسجيل الدخول بالرمز غير متاح هنا حاليًا." is a draft that needs native review).
  The person stays on the number. No password step opens (only `404` does, FD-46 point 5), no realm is entered, and
  the request is not repeated.
- Unchanged: password login's `403` (the Rails CSRF refusal) still says "session changed"; the phone code step's
  `403` still asks to sign in again; email code, Google, `422`, `429`, `5xx` and the `404` fallback keep their words.
- Every `403` on the start gets the same words, because the contract gives no reason to tell them apart (CG-013).

**Tests:** `src/phoneSignIn.test.tsx`, "phone sign-in: a refused code request (403)" (English, Arabic, the other
start failures unchanged, password-login `403` unchanged, code-step `403` unchanged). The 403 answer of FD-48's test
now has Work Pulse's real body (no detail code).

---

## FD-50: Phone sign-in with no account goes to Get Started (`/welcome`)

**Date:** 2026-12-29. **Status:** implemented on `feature/phone-no-account-welcome`; not merged, not deployed.
Updates FD-47 point "No account" for the **phone** path only. Work Pulse is unchanged: after a valid code it still
answers `422 auth.no_account` (`docs/architecture/phone_otp_sign_in.md` §5.1).

**Decision (owner, 2026-12-29).** After a valid phone code whose outcome is `no_account`, the screen goes to the
existing Get Started page `/welcome` (Join an existing business, My business already added me, Create a new business
— not available yet) instead of showing the Join / Create choices on the sign-in screen.
- The navigation replaces the spent code step, so Back does not return to it; it leaves `/sign-in`, so the attempt
  and the challenge are forgotten.
- Nothing else changes: no session, no realm, no `/me`, nothing created. `/welcome` only offers links.
- An existing eligible account still signs in and opens the app (FD-46, FD-47).
- The other phone outcomes (inactive, pending activation, unavailable) keep the outcome screens of FD-47.
- Email code and Google sign-in keep FD-47's in-place outcome screen (email: changed by FD-51).
- The account is decided only by Work Pulse, after the code; the screen only follows its answer. Before a valid code
  everything reads the same for every number (FD-47 point 1).

**Tests:** `src/phoneSignIn.test.tsx` ("no account: opens Get Started …"), `e2e/phone-sign-in.spec.ts` (unknown
number after its valid code → `/welcome`, no session).

**Where:** `apps/web/src/screens/SignInScreen.tsx`.

## FD-51: Sign-in is the single entry point; an email with no account goes to Get Started

**Date:** 2026-12-29. **Status:** implemented on `feature/phone-no-account-welcome`; not merged, not deployed.
Work Pulse is unchanged: the email code session answers `422 auth.no_account` exactly as the phone one does
(`AccountOutcomes`, shared by `email_otps_controller.rb` and `phone_otps_controller.rb`).

**Decision (owner, 2026-12-29).** Existing and new people start in the same place: `/sign-in`.
- The first screen no longer has "New to 3asb? Get started". It offers the mobile number with one Continue, then
  "or", Continue with email and Google (FD-46). Nobody chooses between signing in and getting started before
  entering a contact.
- Its intro no longer says "Welcome back"; the email step's intro neither (en + ar).
- After a valid **email** code whose outcome is `no_account`, the screen goes to `/welcome`, as FD-50 does for the
  phone. The navigation replaces the spent code step; the address is not carried to `/welcome`.
- Unchanged: no account is revealed before a valid code; nothing is created; no session; the other email outcomes
  (inactive, pending activation, unavailable) and every Google outcome keep FD-47's outcome screens.
- `/welcome` is static: it shows Join, My business already added me, and Create a new business as not available
  (Work Pulse has no business sign-up, CG-011). It does not read the answer's `next_steps`, so a `join_workspace`
  marked unavailable by Work Pulse is still shown as a link (the join step itself then decides), as under FD-50.

**Tests:** `src/emailSignIn.test.tsx` ("unknown email: opens Get Started …", "… Back does not return …", the first
screen in English and Arabic: no Get started link), `src/onboarding.test.tsx` ("is not linked from sign-in …").

**Where:** `apps/web/src/screens/SignInScreen.tsx`, `apps/web/src/screens/WelcomeScreen.tsx` (comment),
`packages/i18n/catalogs/{en,ar}/shell.json`.

## FD-52: Public Privacy Policy and data deletion instructions

**Date:** 2026-12-31. **Status:** implemented, awaiting owner review. The text is a DRAFT: not legal advice, it needs
the owner's facts and review by legal counsel, and the Arabic needs native review.

**Context.** Meta (WhatsApp Business Platform) and Google (OAuth consent screen) need a public privacy policy URL,
and Meta also needs data deletion instructions. 3asb had neither.

**Decision.**
- Two public routes, `/privacy-policy` and `/data-deletion` (`https://3asb.com/privacy-policy`,
  `https://3asb.com/data-deletion`). They have no session check and no redirect, so they open signed in or not, and
  they call no Work Pulse endpoint. They are served by the existing SPA fallback (FD-32).
- The text lives in `packages/i18n/catalogs/{en,ar}/legal.json`, typed and exported from the `@3asb/i18n/legal`
  subpath. It is a structured document (sections of paragraphs, lists and sub-headings), not ICU messages, so it
  stays out of the shell catalog and out of the main bundle: the pages and their text are one lazy chunk.
- Inline markup: `[label](href)` for links (https, another legal page, or `mailto:privacy@3asb.com`), and
  `[[To be provided: …]]` / `[[يُستكمل: …]]` for facts only the owner can give (operator's legal name and
  registration, address, effective date, hosting provider, data locations, legal bases, minimum age, response time,
  business closure process and post-closure retention). They render as visible marked placeholders, and while any remains the page
  shows a draft notice. Nothing in that list is invented.
- Privacy contact: `privacy@3asb.com` (owner-confirmed 2026-12-31: the inbox exists on the Resend-verified domain
  `3asb.com` and receives mail). It is a `mailto:` link in both languages, `dir="ltr"` so the address reads correctly
  in Arabic, in "14. Contact us" and in the deletion page's "3. Ask us directly". 3asb's own email is still sent from
  `no-reply@3asb.com` (Work Pulse); this page sends nothing.
- Every statement about data was checked against the Work Pulse implementation on `main` (2026-12-31): schema,
  attachments, encrypted columns, retention jobs, OTP limits, Google claims, attendance location and biometric
  punches (employee number and time only), user deletion (refused when work history exists; deactivation instead).
  SMS codes are not mentioned, because no SMS provider exists.
- Layout: logo and language switch on top, title, date and summary, a contents list (sticky on the reading-start
  side from 64rem), the sections, and links to the other legal page and sign-in. Tokens and logical properties only.
- Sign-in shows "Privacy Policy" and "Data deletion" links (`signIn.privacyPolicy`, `signIn.dataDeletion`, in a
  `signIn.legalLinks` navigation) under every sign-in step, in the screen's own text-link style.

**Tests:** `packages/i18n/src/legal.test.ts` (Arabic/English parity of sections, blocks, links and placeholder
count; markup parsing; the fourteen required sections; owner facts kept as placeholders) and
`apps/web/src/legal.test.tsx` (public access without any API call, signed-in user not redirected, contents
navigation and focus, language and direction switching, Arabic placeholders, deletion page, the sign-in links in
English and Arabic and on another sign-in step). `src/emailSignIn.test.tsx` now allows more than one layout link.
