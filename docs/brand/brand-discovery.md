# 3asb Brand Discovery Report

| | |
|---|---|
| **Brand / project** | 3asb, new React web frontend on the existing Work Pulse backend |
| **Phase** | Initial discovery (pre-ideation) |
| **Date** | 2026-12-15 |
| **Status** | Draft for owner review. Not approved. Nothing here is a final decision. |
| **Method** | Read-only review of the Work Pulse repository (`main` @ `c59055c0`); official competitor websites fetched 2026-12-15; desk research on market data. No customer or stakeholder interviews were conducted. |
| **Framework** | `brand-discovery` skill (`.claude/skills/brand-discovery`): audience, competitors, category, positioning territories |

### How to read this document

Every major claim carries one of these tags:

- **[F] Fact.** Verified in the Work Pulse code or docs (file path given) or on a cited source page.
- **[I] Interpretation.** My strategic reading of the facts. Reasonable people can disagree.
- **[H] Hypothesis.** Plausible, but not yet backed by evidence. Needs validation, usually customer interviews.

Decisions that need the owner are marked **⚑ Decision**. Section 12 collects all of them.

---

## 1. Executive summary

1. **Work Pulse is an operations-control system for multi-branch, cash-handling service businesses, not an HR tool.** [F] Its codebase calls itself an "audit-first ERP" (`CLAUDE.md`). Its deepest modules are branch cash custody (till handovers, deposits, daily reconciliation), inventory and purchasing, attendance and payroll, all under one permission and audit model. Inventory and finance have the most code changes in 2026 (`git log`).
2. **It was built around a real salon chain.** [F] It has a salon service catalogue, towel laundry tracking, business days that close after midnight ("a salon open until 03:00"), Fresha-style roles, SAR and EGP currencies, and Egyptian or Saudi mobile numbers (`app/models/service.rb`, `app/controllers/laundry/`, `memory/MEMORY.md`, `app/models/business.rb`, `config/locales/en.yml`). [I] This is its sharpest asset: it encodes how a real multi-branch service business runs, not a generic HR form.
3. **Its rare quality is accountability.** [F] Financial history is immutable, corrections are append-only, and every action is traced to a person, time and reason. Cash custody is an unbroken chain of accepted handovers (`CLAUDE.md`, `docs/adr_till_accounting_domain.md`). [I] None of the eight competitors reviewed leads with this. They lead with "all-in-one", "AI" or "simple".
4. **Leading as "HR software" would be weak.** [F] Gulf HR players (Jisr, Bayzat, ZenHR) lead on local compliance: GOSI, Mudad/WPS, Muqeem. Work Pulse has none of these integrations (codebase search, section 2.5). [I] 3asb would enter that category behind on its main buying criterion.
5. **Leading as "all-in-one business management" would also be weak.** [F] Odoo, Zoho One and Daftra already claim it, with accounting, CRM and invoicing that Work Pulse lacks (section 3). [I] 3asb would lose a feature-count comparison.
6. **Recommended positioning (provisional): a branch operations platform for multi-branch service businesses.** It is the one place where an owner sees who worked, where the cash went and where the stock went, in every branch, with a name and a time on every step. Proposed beachhead: multi-branch salons and beauty businesses, then adjacent cash-and-shift businesses. [H] This must be validated with interviews before ideation commits to it.
7. **Critical constraint for the frontend.** [F] The current `/api/v1` covers only auth, employees, attendance, shifts, requests and payroll (`docs/api/openapi.yaml`). It has **no endpoints for cash, finance, inventory or laundry**. With the backend frozen, a React 3asb can deliver only the workforce half of the recommended promise. **⚑ Decision D1.**
8. **Market fit for Egypt versus Saudi is unresolved.** [F] Product defaults are Saudi: SAR is the default currency and Riyadh appears in the seeds (`db/schema.rb`, `db/seeds.rb`). EGP and Egyptian phone numbers are also supported. **⚑ Decision D2: launch market.**
9. **Personality direction: "the calm, exact branch controller".** Professional and plain-spoken, powerful underneath but simple on the surface, modern, approachable rather than corporate, and functional with an emotional payoff of control. Arabic should be a first language, not a translation.
10. **Biggest gap: no customer voice.** Every audience statement in this report is desk research or inference from the code. Section 12 lists the interviews needed.

---

## 2. Actual product analysis (Work Pulse)

### 2.1 Evidence base

[F] I reviewed the code read-only on `main` @ `c59055c0` (2026-12). Sources:

- `CLAUDE.md`
- `docs/architecture/module-boundaries.md`
- the ADRs in `docs/`
- `docs/api/openapi.yaml`
- `app/models`, `app/controllers`, `app/services`
- `config/locales/`, `db/schema.rb`, `db/seeds.rb`
- `memory/`
- git history (1,084 commits since 2026-05-07)

I ran no commands that change state: no migrations, tests, servers or scripts. Secrets files were not opened.

### 2.2 What the product does

[F] Six business domains in one Rails modular monolith (`docs/architecture/module-boundaries.md` §2), plus a seventh, `platform`, that is approved but not built (`docs/adr_platform_admin_identity.md`).

| Domain | Verified capabilities (code evidence) |
|---|---|
| **Organization & Access** | Multi-tenant (`business_id` on every record), branches, users, dynamic permission roles with per-permission branch scopes (`self` / `current_shift_branch` / `selected_branches` / `all_branches`), self-registration links, activation invites, OTP verification (`app/models/organization_access/`, `docs/adr_otp_verification.md`) |
| **Workforce** | Employee profiles, onboarding via employee data requests (with revisions), departments, job titles, insurance profiles, holidays, shift templates, rule profiles, assignments (overnight shifts handled), employee requests (leave, permissions, punch corrections, advances), performance reviews and observations (`app/models/workforce/`, `app/services/requests/`, `app/controllers/performance/`) |
| **Attendance & Payroll** | Mobile check-in with geolocation validation, biometric devices and punch logs, attendance imports, penalty rules, salary profiles, payroll periods with a review lifecycle (draft → under review → branch review → finalized → paid), adjustments, bonuses and deductions, advances, employee obligations, salary holds (`app/services/attendance/geolocation_validator.rb`, `app/models/attendance_payroll/`, `memory/MEMORY.md`) |
| **Finance & Sales (cash)** | Daily reconciliation per branch per business day, opening float, till custody chain (handovers the recipient must accept), deposits and verification, refunds, remaining deposit balances (append-only ledger), custody accounts, balance requests, expenses (categories, tags, allocations, recurring), bank statements and disputes, POS and card-acquirer sales import (mada referenced) (`docs/adr_till_accounting_domain.md`, `app/controllers/finance/`) |
| **Inventory & Purchasing** | Warehouses, products with barcodes and images, purchase requests and advances, goods receipts and supplier settlement, stock issues (with import and approval workflow), transfers with approvals and in-transit tracking, stock counts, adjustments, average cost (`app/controllers/inventory/`) |
| **Laundry (salon-specific)** | Towel types, towel transfers, laundry batches, standard cost rates, laundry cost report (`app/controllers/laundry/`) |
| **Reporting** | Read-only cross-domain reports, enforced by a boundary spec (`docs/architecture/module-boundaries.md`) |

Cross-cutting [F]:

- **Full EN + AR with RTL.** Every user-facing string needs both `en` and `ar` keys (`CLAUDE.md`, `config/locales/`).
- **Multi-currency.** SAR and EGP, with Arabic symbols (`app/models/business.rb`).
- **Business day independent of calendar day.** It rolls over at a configurable hour (`CLAUDE.md`).
- **Durable, append-only audit trail.** Failed audit writes are monitored (`docs/durable_audit_operations.md`).
- **PWA manifest.** Installable web app (`public/manifest.json`).
- **Separate mobile app.** A React Native app already uses `/api/v1` (`docs/adr_api_contract_and_clients.md`).
- **Dark-by-default theme.** The current UI is a custom CSS-variable design system with dark and light modes (`memory/theme_light_dark_system.md`).

### 2.3 Problems it solves (inferred from what it enforces)

- [F→I] **"Where did the cash go?"** Every cash transfer between people is a recorded, accepted handover. The current holder is derived from the chain. A cashier cannot work before receiving the opening float (`CLAUDE.md`, "Till Custody Chain"). This solves leakage and blame disputes in cash businesses.
- [F→I] **"Who actually worked, and what do we owe them?"** Geofenced or biometric punches feed shift-aware attendance, penalty rules and a reviewed payroll with branch sign-off.
- [F→I] **"Where did the stock go?"** Immutable stock documents, approved transfers, counts and average cost.
- [F→I] **"Who can see and do what in which branch?"** Per-permission branch scopes, rather than one manager per branch (`CLAUDE.md`, "Data scoping").
- [I] **"Can I trust the numbers when I'm not there?"** This is the common thread. The product is designed for an owner who cannot stand in every branch.

### 2.4 Who uses it (from roles and screens)

[F] Default role types and permission groups (`app/models/organization_access/permission_role.rb`) cover employees, onboarding, insurance, attendance, payroll, adjustments, requests, shifts, reports, inventory, stock issues and transfers, performance, and daily reconciliation. Namespaces separate cashier-facing screens (root), admin, finance, inventory and performance (`CLAUDE.md`, "Namespaces").

[I] The users are:

- the owner, who holds all permissions implicitly
- finance and operations staff
- branch-level staff: cashiers and branch leads
- inventory or warehouse staff
- HR or payroll admins
- employees, through the mobile app and requests

### 2.5 Maturity

| Area | Signal | Read |
|---|---|---|
| Inventory | Highest churn in 2026: 557 view, 486 service and 221 controller file-changes (git) | [I] Most invested and still evolving |
| Finance / cash | 385 view and 296 service file-changes; formal ADR; UAT doc for till handover (`docs/till_handover_uat.md`) | [I] Core and deliberate; tested with users (UAT exists) |
| Payroll & attendance | 182 and 98 service file-changes; review lifecycle; API coverage | [I] Mature enough to expose to mobile |
| Access / permissions | Recent large refactor (2026-12-06, PR #204); security reviews in `docs/security/` | [I] Recently restructured; stabilising |
| Laundry, performance | Low churn | [I] Smaller, niche or early |
| Platform admin / support access | ADR accepted, **nothing implemented** | [F] Not available |
| Regional compliance | No GOSI, Mudad/WPS, ZATCA or Egyptian e-invoice integration found (codebase search). The only related item is an internal "social insurance" profile field | [F] Gap compared with Gulf HR competitors |
| Known issues | 77 deferred bugs tracked (`docs/quality/deferred-bugs.md`) | [I] Normal for its age; needs a release-readiness view |

[F] The product is young. The first commit was 2026-05-07, and activity peaked in October and December 2026. [F] No evidence in the repository shows how many businesses use it in production. **⚑ Open question Q1.**

### 2.6 What it does differently from typical HR or business software

- [F] **Audit as the core rule, not a feature.** Records are voided or reversed, never edited or deleted, and the database enforces append-only behaviour (`CLAUDE.md`, "Project Philosophy").
- [F] **Physical cash is modelled as custody between named people.** No reviewed competitor's homepage mentions cash custody or till handover (section 4).
- [F] **Operations-first UI principles.** "Design for operational staff under time pressure": blocking states that explain the next action, and financial state never hidden (`CLAUDE.md`, "UI / UX Principles").
- [F] **Branch-native time.** The business day can end at 03:00, and overnight shifts are handled.
- [I] **People, cash and stock in one accountable record.** HR tools (Jisr, Bayzat, BambooHR) stop at people. POS tools (Foodics, Fresha) stop at sales. ERPs (Odoo, Zoho) cover everything generically. Work Pulse joins the three things a branch manager actually handles.

### 2.7 Constraint that shapes the brand promise

[F] `docs/api/openapi.yaml` exposes `/api/v1` paths only for:

- auth and `me`
- employees, users, branches, departments, job titles, holidays
- attendance and attendance records
- shifts and shift assignments
- employee requests, adjustments, advances
- payroll periods, entries and line items
- registration
- three report endpoints

There are no paths for finance, cash, inventory, laundry or performance. [F] The project rules say the backend, database and APIs stay unchanged. [I] So a React 3asb frontend can only use the workforce half of the product. If the brand promises "people, cash and stock", the first 3asb web release cannot deliver cash and stock. **⚑ Decision D1.**

---

## 3. Market and category analysis

### 3.1 How the category is structured (as seen on competitors' own sites, 2026-12-15)

[F, from section 4 sources] Five overlapping groups:

1. **All-in-one business suites.** Odoo ("All your business on one platform."), Zoho One ("Operating system for businesses", Arabic page), Daftra ("The Ultimate ERP System to Run Your Business"). Broad and modular, priced per user.
2. **Global HRIS.** BambooHR ("From HR platform to HR partner with Bamboo AI"), Factorial ("AI that runs HR, finance and IT"). Office-centred, with no Arabic or MENA presence on their pages.
3. **Frontline and shift workforce apps.** Connecteam ("Manage your entire team without the chaos"), Deputy ("Make shift work simpler, faster, and more profitable"). Built for deskless and hourly work, with no Arabic or MENA presence on their pages.
4. **Gulf and MENA HR and payroll.** Jisr ("The all-in-one platform for employee management"), Bayzat ("HR, Payroll & Hiring — Built for the GCC"), ZenHR ("AI-Powered HR Software. More peace of mind."). They win on local compliance and Arabic.
5. **Vertical POS and booking.** Foodics (restaurants, MENA) and Fresha (salons and spas, global). They own the sale and the booking, not the workforce or the cash after the sale.

### 3.2 Conventions everyone follows (and could be broken)

| Convention | Evidence | Keep or break? |
|---|---|---|
| "All-in-one" / "one platform" claims | Odoo, Jisr, Zoho One, Daftra, Connecteam | [I] **Break.** It is saturated and 3asb cannot win on breadth. |
| AI as the headline | BambooHR, Factorial, Bayzat, ZenHR, Deputy | [I] **Break.** Work Pulse has no AI features (code search), and leading with AI would be untrue. |
| Office-worker imagery and HR-manager buyer | BambooHR, Factorial, Jisr, Bayzat | [I] **Break.** The 3asb buyer is an owner of branches with cashiers and shift staff. |
| Logo walls and compliance badges (ISO 27001, SOC 2) | Jisr, Bayzat, Daftra, Deputy | [I] **Keep eventually.** Trust is the core value, but 3asb has no certifications or logos yet (Q1). |
| Free trial, no card | Connecteam, Deputy, Daftra, Zoho | [I] Pricing and commercial decision, out of scope here (Q6). |
| Arabic as a language switch on an English-first brand | Jisr, ZenHR, Daftra, Foodics, Odoo | [I] **Opportunity.** Arabic-first brand voice (section 10). |

### 3.3 Category shifts

- [F] AI is the headline on 5 of the 12 homepages reviewed (BambooHR, Factorial, Bayzat, ZenHR, Deputy). [F] Work Pulse has no AI or LLM integration (code search for OpenAI, Anthropic, LLM and GPT found none).
- [F] Saudi Arabia's SME base is large and growing: about 1.7 million active SME commercial registrations and 8.8 million SME workers in 2025, per a Qoyod report citing Monsha'at; total active commercial registrations exceeded 1.9 million in Q2 2026 (Ministry of Commerce, via search results). Definitions differ between sources, so treat these as orders of magnitude.
- [F] Egypt is mostly micro and informal. OECD estimated about 53% of establishments unregistered (2017). World Bank research cites more than 60% of private firms informal, and 93–99% of establishments have fewer than 10 employees (2017 census). [I] The Egyptian addressable market for paid multi-branch software is the formal, multi-branch minority, which is much smaller than the headline business count suggests.
- [H] Salons and beauty services in Saudi Arabia are growing. Market-size estimates vary widely (USD 3.7 billion for 2025 from one research vendor; about 8,300 salons in a 2025 directory count). No official count was found, so these are low-confidence.

### 3.4 Moats incumbents hold

- [F] Compliance integrations: Jisr lists GOSI, Nitaqat, Muqeem and WPS/Mudad.
- [F] Ecosystems and breadth: Odoo claims 40,000+ community apps and Zoho One more than 45 apps.
- [F] Installed base: BambooHR claims 30,000+ companies, Connecteam 90,000+, Bayzat 4,000+ and Foodics 40,000+ restaurants. These are self-reported.
- [I] 3asb's possible moat is **operational depth in one vertical**: cash custody rules, salon business days and towel costs. These are hard for horizontal tools to copy and easy for target owners to recognise.

### 3.5 Category vocabulary

- [I] Category vocabulary: "HRIS", "HCM", "workforce management", "ERP", "all-in-one".
- [H] Owner vocabulary, likely, to be validated in interviews: "عجز" (cash shortage), "العهدة" (custody), "تقفيل اليوم / تقفيل الدرج" (closing the day / the drawer), "الحضور والانصراف" (attendance), "الجرد" (stock count), "الفروع" (branches).
- [I] The gap between the two vocabularies is an opening. 3asb can speak the owner's words.

---

## 4. Competitor comparison matrix

All fact columns come from the vendors' own pages, fetched 2026-12-15 (URLs in section 13). Prices are as shown on the page and change often. "Not shown" means the fetched page did not show it.

| | Target customers | Positioning (hero, verbatim or translated) | Main capabilities | Brand personality and visual cues | Arabic / MENA | Pricing seen |
|---|---|---|---|---|---|---|
| **Odoo** | Micro to large (1–5, 5–50, 50–250, 250+), many industries | "All your business on one platform." / "Simple, efficient, yet affordable!" | Full ERP: accounting, CRM, sales, POS, inventory, manufacturing, HR, payroll, 40k+ community apps | Irreverent ("No corporate bullsh*t"), hand-drawn doodles, app-icon grid | Arabic site. Cairo event listed (2026-12-15) | One app free; Standard CAD 35.20/user/mo |
| **Zoho One / People** | All sizes; 46k+ companies (One) | "Operating system for businesses" (translated) / People: "HR software that suits all types of businesses" (translated) | 45+ apps across sales, finance, HR, operations; People: core HR, attendance, performance, payroll and expenses | Confident and playful; dashboards, rating badges | Pages served in Arabic | Per-employee or flexible per-user; price not rendered |
| **BambooHR** | SMB to mid-size; 30k+ companies | "From HR platform to HR partner with Bamboo AI" | HR data, hiring, payroll and time, benefits, performance, compensation | Warm, people-first, AI-forward; dark green brand | Not mentioned; data hosted in US, CA, IE | $10–25/employee/mo; flat $250+/mo for 25 or fewer |
| **Factorial** | Mid-market; retail, hospitality and others | "AI that runs HR, finance and IT. Less admin. More growth." | Time, shifts, talent, payroll, IT/MDM, expenses, AI agent | Direct, punchy, AI-led | Not mentioned (EU focus) | From $8/user/mo; quote-based |
| **Connecteam** | Small teams to enterprise; deskless industries; 90k+ businesses | "Manage your entire team without the chaos" | Time clock, scheduling, tasks, forms, chat, HR, training | Upbeat, simple, reassuring; bright, clean | Not mentioned | Free for up to 10 users; Ops Basic $29/mo for 30 users |
| **Deputy** | Hourly, shift-based; multi-location and franchise | "Make shift work simpler, faster, and more profitable" | Scheduling, timekeeping (biometric, geofence), labour compliance, HR, payroll add-on, AI | Confident and practical; product-led | Not mentioned (AU, US, UK) | $5–9/user/mo; $30 minimum |
| **Jisr** | Saudi; 50–3,000 employees | "The all-in-one platform for employee management" / "Where HR and Finance move as one" | HRIS, GOSI, Nitaqat, Muqeem, WPS/Mudad, payroll, spend, travel, attendance, performance | Enterprise B2B, compliance-led; ISO and SDAIA badges | Arabic. KSA only | Not shown |
| **Bayzat** | UAE and KSA; 11–300+ employees; 4k+ companies | "HR, Payroll & Hiring — Built for the GCC" | Core HR, attendance and shifts, payroll, ATS, finance (AP, expenses, cards), insurance, AI | Modern, friendly, AI-forward; purple | Arabic supported. GCC | Quote-based |
| **ZenHR** | MENA incl. Egypt, KSA, UAE, Jordan | "AI-Powered HR Software. More peace of mind." | Payroll, attendance, ESS/MSS, performance, ATS, EWA | Polished, warm; soft blue and teal | Arabic site. Egypt listed | Quote-based |
| **Daftra** | MENA SMBs (KSA, Egypt, Gulf) | "The Ultimate ERP System to Run Your Business" | Invoicing, POS, accounting, inventory, HRM, CRM; ZATCA phase 2 | Promotional, icon-led, compliance seals | Arabic. MENA | 14-day trial; prices on a separate page |
| **Fresha** *(salon vertical reference)* | Salons and spas, 120+ countries | "The #1 software for Salons and Spas" | Booking, calendar, POS, payments, marketing, team scheduling, inventory | Energetic, testimonial-heavy | No Arabic UI seen | Subscription; 7-day trial |
| **Foodics** *(cash and POS reference)* | Restaurants and cafés; KSA, UAE, Egypt and more | "Cloud-based POS & restaurant management system" | POS, KDS, payments, accounting, supply and inventory, financing, BI | Bold, product-led | Arabic. MENA | Per country |

### 4.1 Strengths, weaknesses and opportunities for 3asb

All [I], derived from the matrix.

| Competitor | Dangerous because | Weakness from a multi-branch owner's view | 3asb opportunity |
|---|---|---|---|
| Odoo | Cheap, broad, Arabic, present in Egypt | Generic; needs partners or setup; no cash-custody concept | "Built for how branches actually run" against "configure everything yourself" |
| Zoho One | Huge suite, Arabic, low per-user cost | Many separate apps; HR and finance are not one accountable chain | One accountable record instead of 45 apps |
| BambooHR | Brand trust, polish | No MENA presence; office-centric | Not a direct rival in the region; a quality benchmark only |
| Factorial | Mid-market HR and finance blend | No MENA presence | Same as BambooHR |
| Connecteam | Free tier, frontline UX | No Arabic; no payroll compliance, cash or stock | Arabic-native frontline experience |
| Deputy | Best-in-class shift and hourly focus, geofence, biometrics | No Arabic or MENA; payroll is US-centred | Shift and attendance parity is expected; the cash chain sets 3asb apart |
| Jisr | Saudi compliance depth, Arabic | Starts at 50 employees; HR and finance, no branch cash or stock | Smaller multi-branch operators; operations, not HR admin |
| Bayzat | GCC brand, finance features | HR-first; no branch cash or stock | Same as Jisr |
| ZenHR | Egypt and MENA coverage, Arabic | Pure HR | Operations depth |
| Daftra | Arabic ERP for SMBs incl. Egypt, ZATCA | Accounting-led; HR and attendance secondary | Workforce plus cash control depth |
| Fresha | Owns salon booking and POS | No HR, payroll or cash custody | Complement, not competitor: "what happens after the sale" |
| Foodics | Owns restaurant POS in MENA | No HR or payroll | Same complement logic for food and beverage |

[I] **The status-quo competitor is probably the real one:** WhatsApp groups, paper float sheets, Excel payroll and the owner's own visits. [H] Validate in interviews.

---

## 5. Target audience profiles

[H] **All segment profiles are hypotheses** built from the product's roles and the competitor landscape. No interviews were conducted.

### Priority 1: multi-branch owner-operator (buyer)

- **Who:** owns 3 to about 30 branches of a cash-handling service business (salon or beauty first), usually not on site.
- **Problems:** cash shortages with no clear owner; attendance disputes; stock disappearing; finding out late.
- **Goals:** control without being everywhere; fair, defensible decisions about staff; growing branches without losing grip.
- **Frustrations with software:** generic ERPs that need consultants; HR tools that ignore cash and stock; English-first interfaces for Arabic-speaking teams.
- **Expectations:** one view across branches; numbers they can trust; works on a phone.
- **What builds trust:** proof that records cannot be quietly changed; a full timeline of who did what; a local reference customer (the origin salon chain, if permitted, Q4); Arabic support.

### Priority 2: operations and finance manager (champion, daily power user)

- **Problems:** reconciling deposits against sales and bank statements; chasing handovers; month-end payroll with branch sign-offs.
- **Goals:** close days and months quickly; spot gaps early.
- **Frustrations:** manual reconciliation in Excel; no audit trail when numbers change.
- **Expectations:** queues of what needs action; exports; clear statuses.
- **What builds trust:** append-only ledgers; reasons required for write-offs (both exist, `CLAUDE.md`).

### Priority 3: branch manager, cashier and shift lead (daily user, adoption gatekeeper)

- **Problems:** blame for cash shortages; unclear shift rules; slow approvals.
- **Goals:** a clean handover; no disputes; quick requests.
- **Frustrations:** complex screens under time pressure.
- **Expectations:** one obvious next action, in Arabic, on a phone.
- **What builds trust:** the record protects them too. An accepted handover proves they passed the cash on.

### Secondary segments

- **HR and payroll admin.** Real user, but the HR category is crowded and Work Pulse lacks Gulf compliance integrations.
- **Accountant or external bookkeeper.** Needs exports. Accounting is not a Work Pulse module.
- **Employees.** Users of the mobile app (punch, requests, payslips), not buyers. The experience affects adoption, not the purchase.

### Why this priority order

[I]

- The owner pays and feels the core pain (trust across branches).
- The ops and finance manager uses the deepest modules daily.
- Branch staff decide whether data is entered honestly and on time.
- HR-led buyers would pull 3asb into the compliance race it currently loses (section 2.5).

---

## 6. Customer problems and needs

| Problem (owner's words, hypothesised) | Who feels it | Work Pulse capability today | Gap |
|---|---|---|---|
| "The drawer is short and nobody knows why." | Owner, ops, cashier | Till custody chain, deposits, remaining-balance ledger | Not in the API; no React path (D1) |
| "I can't tell who actually worked at which branch." | Owner, HR, branch manager | Geofenced and biometric punches, shift assignments | — |
| "Payroll takes days and staff dispute it." | HR, ops, employees | Reviewed payroll lifecycle, penalty rules, adjustments | No WPS/Mudad or Egyptian insurance filing |
| "Stock moves between branches and vanishes." | Owner, inventory | Approved transfers, in-transit tracking, counts | Not in the API |
| "Managers see too much, or too little." | Owner | Per-permission branch scopes | — |
| "When I'm away I find out too late." | Owner | Dashboards, audit-failure monitoring | [F] SMS, WhatsApp and email messaging exists (`app/services/messaging.rb`), but I found it used only for verification codes (`app/jobs/verification/`). The old notification system was removed (`module-boundaries.md` §3.2). [H] Proactive operational alerts are a gap |
| "Our team works in Arabic." | Everyone | Full AR and RTL | — |
| "Government filings eat my month." | HR (KSA especially) | — | Major gap compared with Jisr, Bayzat and Daftra |

---

## 7. Brand positioning opportunities (territories)

Not committed. These are inputs to Brand Ideation.

### Territory A: "Every branch, accounted for" (accountability and control)

- **Statement:** 3asb gives owners of multi-branch businesses a trustworthy record of who worked, where the cash went and where the stock went, with a name and a time on every step.
- **Why it could work:** it is the product's actual design rule (audit-first, custody chain), and no reviewed competitor leads with it.
- **Who resonates:** owners not on site; ops and finance managers.
- **Who competes here:** nobody leads with it among the eight reviewed.
- **Rejects:** "all-in-one", AI hype, HR-admin framing.
- **Risk:** can read as surveillance or distrust of staff. Must be framed as fairness that protects everyone. Depends on D1 to be fully true in the React product.

### Territory B: "Built for branch businesses" (vertical operations)

- **Statement:** operations software that understands salons and other cash-and-shift branch businesses: the 3 a.m. close, the float, the towels, the handover.
- **Why it could work:** product details prove deep vertical knowledge (`app/models/service.rb`, laundry).
- **Who resonates:** salon and beauty chain owners.
- **Who competes here:** Fresha owns salon booking but not operations.
- **Rejects:** horizontal, everyone-and-anyone positioning.
- **Risk:** too narrow for international ambition; laundry and towel features look niche to other verticals.

### Territory C: "Arabic-native operations" (home-grown)

- **Statement:** the operations platform that thinks in Arabic, for Arab businesses, built where they work.
- **Why it could work:** global players show no Arabic or MENA presence; regional players are mostly English-first sites with an Arabic switch.
- **Who resonates:** Egyptian and Saudi operators and staff.
- **Who competes here:** partially Jisr, Daftra, ZenHR and Foodics, which all offer Arabic.
- **Rejects:** imported-SaaS feel.
- **Risk:** Arabic alone is not a differentiator against regional players; it limits the international story.

### Territory D: "HR and workforce for the MENA frontline" (category play)

- **Statement:** attendance, shifts and payroll for deskless teams across MENA.
- **Why it could work:** it matches exactly what the API can serve today (D1).
- **Who resonates:** HR and ops in shift businesses.
- **Who competes here:** Deputy and Connecteam globally; Jisr, Bayzat and ZenHR regionally.
- **Rejects:** cash and stock.
- **Risk:** crowded, compliance-driven, and it throws away the product's most distinctive half.

### Territory E: "The business operating system" (all-in-one)

- **Statement:** run your whole business on 3asb.
- **Why it could work:** it sounds big.
- **Who resonates:** everyone, so no one in particular.
- **Who competes here:** Odoo, Zoho One, Daftra.
- **Rejects:** nothing.
- **Risk:** [I] untrue today (no accounting, CRM or invoicing) and unwinnable on breadth.

---

## 8. Recommended positioning (provisional)

**Category:** Business **operations** platform for multi-branch service businesses. Use workforce management as the entry point, not the category name.

[I] Reasoning against each option the brief asked about:

| Option | Fit with actual product | Market evidence | Verdict |
|---|---|---|---|
| HR management software | Partial: strong attendance and payroll, but no Gulf compliance | Crowded; local players win on compliance (Jisr, Bayzat, ZenHR) | ✗ as the primary category |
| Workforce management software | Good: shifts, geofence, biometrics, payroll | Deputy and Connecteam lead globally, absent in Arabic; open regionally | ◐ strong **entry point** and first release (matches the API) |
| **Business operations platform** | **Best**: people + cash + stock + permissions + audit | No reviewed competitor holds "branch operations control" | ✓ **recommended category** |
| All-in-one business management | Weak: no accounting, CRM or invoicing | Owned by Odoo, Zoho, Daftra | ✗ |

**Primary problem to own:** an owner cannot see or trust what happens in each branch when they are not there.

**Core value proposition (draft wording, for ideation to rework):** *Every shift, every riyal or pound, every item: accounted for, branch by branch.*

**Proposed positioning statement:**
For owners of multi-branch service businesses in Egypt and the Gulf who can't be in every branch, 3asb is the operations platform that keeps a trustworthy, named record of people, cash and stock. Unlike HR tools that stop at payroll or ERPs you must configure yourself, 3asb is built around how branches really run, from the opening float to the late-night close.

**Beachhead:** [H] multi-branch salons and beauty businesses, where the product originated. Then adjacent cash-and-shift branch businesses: cafés, laundries, clinics, small retail chains.

**Sequencing that respects D1:** [I] if the API stays frozen, launch the brand with the full positioning. The first React release should deliver the workforce half well, with the cash and stock story on the existing Rails UI or a public roadmap. Never claim web features that do not exist in 3asb yet.

**Confidence:** medium on the category (backed by code and market evidence); low on beachhead and wording (no interviews).

---

## 9. Brand personality

| Dimension | Recommendation | Why |
|---|---|---|
| Professional ↔ Friendly | **Professional, warm in tone** (about 65/35) | Money and payroll demand seriousness; branch staff need warmth to adopt it |
| Simple ↔ Powerful | **Powerful core, simple surface** | The domain is deep (custody chains, scopes); the UI rules demand "one obvious next action" (`CLAUDE.md`) |
| Traditional ↔ Modern | **Modern, grounded in familiar business artefacts** (receipts, ledgers, stamps) | Modern SaaS expectations, but the trust metaphors are old and local |
| Corporate ↔ Approachable | **Approachable** | Buyers are owner-operators, not enterprise procurement |
| Functional ↔ Emotional | **Functional first, emotional payoff of control and fairness** | The value is concrete; the feeling is "I can trust my branches" |

**Character (working description):** the calm, exact branch controller. Never panics, never guesses, writes everything down, and treats staff fairly because the record speaks for itself.

**Is / is not:**

- Precise, not pedantic
- Calm, not cold
- Firm, not suspicious
- Plain-spoken, not slangy
- Local, not provincial

**Avoid:** AI hype, "revolutionise", surveillance language ("catch your staff"), corporate jargon.

---

## 10. Arabic and English communication

[I] unless marked.

- **Arabic is a first language, not a translation.** [F] The product already requires parity: every string has `en` and `ar` keys, with RTL support. The brand should write Arabic copy first for Arabic markets and adapt, not translate, into English.
- **Register:**
  - Product UI: clear Modern Standard Arabic close to everyday speech ("white Arabic"). It reads naturally in Egypt and the Gulf.
  - Marketing: dialect is allowed per market (Egyptian for Egypt, Saudi or Gulf for KSA), never mixed in one asset.
  - [H] Egyptian dialect in a Saudi B2B context can read as informal. Validate.
- **Operational vocabulary:** use the words owners already use (section 3.5) over translated SaaS terms. For example, "العهدة" and "تقفيل اليوم" rather than literal translations of "custody workflow". [H] Validate the vocabulary per market; Egyptian and Saudi usage differ.
- **Numbers and money:**
  - [F] Currency symbols exist in both scripts (ر.س / SAR, ج.م / EGP).
  - Decide Western versus Arabic-Indic digits per market. [H] Egypt and KSA commonly use both, so this needs a style rule.
- **Bidirectional layout:** names, amounts, codes and Latin brand text inside Arabic sentences must be tested early, especially the name itself (below).
- **The name "3asb":**
  - [I] It is Arabizi: the digit "3" stands for the letter ع. **[F] Update 2026-12-15: the owner confirmed the Arabic form as عصب.** Pronunciation guidance and trademark checks are still open (Q3).
  - Possible readings: عَصَب ("nerve, sinew", and figuratively "lifeblood", as in "عصب الاقتصاد") and its relative عصبي ("nervous, irritable").
  - Risks to check during ideation, without changing the name:
    1. Non-Arabic readers may say "three-asb".
    2. Formal Gulf B2B audiences may see Arabizi as casual.
    3. Search and trademark distinctiveness.
    4. Negative connotations through عصبي.
  - Upside: a short, ownable, regional-feeling name, and a possible "nerve centre of the business" story. The brand needs an official Arabic-script form and a pronunciation guide.
- **International expansion:** keep the English voice plain and global. Avoid region-only jokes in core messaging. Make the accountability promise the constant across languages.

---

## 11. Strategic differentiation

| Differentiator | Evidence | Defensibility |
|---|---|---|
| Accountability by design: immutable records, append-only corrections, a reason required for irreversible actions | [F] `CLAUDE.md` philosophy and DB-enforced audit tables | High: architectural, slow to copy |
| Cash custody chain between named people | [F] `docs/adr_till_accounting_domain.md` | High: absent from all reviewed competitors' positioning |
| People + cash + stock in one permissioned record | [F] six domains, one permission model | Medium: ERPs could assemble it, but generically |
| Branch-native time (business day, overnight shifts) | [F] `BusinessDay`, overnight shift handling | Medium |
| Vertical depth for salons and beauty | [F] services, towels, laundry cost | Medium: niche but credible proof |
| Arabic and RTL parity | [F] locales and RTL CSS | Low against regional players; high against global ones |
| Fine-grained branch scopes per permission | [F] `OrganizationAccess::BranchAccess` | Medium |

**Not differentiators today:**

- [F] AI
- [F] Gulf compliance integrations (GOSI, Mudad/WPS, ZATCA)
- [F] accounting
- [I] breadth
- [F] installed base and certifications: no evidence found (Q1)

---

## 12. Risks, assumptions and open questions

### 12.1 Decisions needed from the owner

| # | Decision | Options | My recommendation |
|---|---|---|---|
| **D1** | The brand promise versus a frozen API: React can reach only the workforce endpoints | (a) Keep the backend frozen; brand the full promise; React v1 covers workforce, with cash and stock left on Rails or the roadmap. (b) Approve future, separate API work for cash and stock. (c) Narrow the brand to workforce (Territory D). | (a) now, (b) as a planned later phase. Avoid (c). |
| **D2** | Launch market | Egypt first / Saudi first / both | Decide from where paying customers are (Q1). Code defaults suggest Saudi; the brief says Egypt. |
| **D3** | Category | Operations platform (recommended) / workforce / HR / all-in-one | Operations platform, entered through workforce |
| **D4** | Beachhead vertical | Salons and beauty first / horizontal multi-branch from day one | Salons and beauty first, if the origin customer can be a reference |
| **D5** | Relationship between Work Pulse and 3asb | 3asb replaces Work Pulse everywhere (incl. the mobile app) / 3asb is the web product only / Work Pulse stays as an internal codename | Needed before identity work (affects the app icon, PWA and mobile store listing) |
| **D6** | Personality direction (section 9) | Approve / adjust | Approve as the ideation input |

### 12.2 Open questions (information missing)

- **Q1.** How many businesses and branches use Work Pulse in production today, in which countries, and paying or not?
- **Q2.** What is the target business size (branches and employees) and the price point?
- **Q3.** ~~What is the intended Arabic spelling?~~ Confirmed: **عصب** (owner, 2026-12-15). Still open: the intended meaning and the pronunciation guide. Has trademark or domain availability been checked in Egypt, KSA and internationally?
- **Q4.** Can the origin salon business be named publicly as a reference customer?
- **Q5.** Is Gulf or Egyptian payroll compliance (GOSI, Mudad/WPS, Egyptian social insurance filing) on the product roadmap? It decides how hard 3asb can lean on payroll.
- **Q6.** Commercial model: free tier, trial, per-branch or per-employee pricing? Out of scope here, but it shapes the messaging.
- **Q7.** The palette is inconsistent. `docs/brand/00-visual-inspiration.md` records Marigold Yellow, Ink Black, Register Green and warm neutrals. This brief lists warm yellow, ink black, **brick red**, warm off-white, **beige** and green. Which set is the inspiration? I did not edit the note.

### 12.3 Assumptions in this report

- [H] Owners, not HR managers, are the buyers.
- [H] Cash leakage and attendance disputes are top-three pains for the target segment.
- [H] The status quo (WhatsApp, paper, Excel) is the main competitor.
- [H] The salon vertical can be a beachhead without making the brand feel salon-only.
- [I] Competitor homepages reflect their positioning. Homepages change; findings are dated 2026-12-15.

### 12.4 Risks

- **Promise gap (D1).** The brand claims more than the React app can show.
- **Surveillance perception.** Accountability framed as distrust would hurt staff adoption.
- **Compliance gap.** HR-led buyers in KSA will compare 3asb with Jisr or Bayzat and find GOSI and Mudad missing.
- **Name risk** (section 10).
- **Evidence risk.** No primary research was done. Market sizes come from secondary and partly commercial sources with conflicting definitions.
- **Visual risk** (for later). Dark green is BambooHR's brand colour; any green needs care. The `frontend-design` skill flags warm cream and serif combinations as a generic AI look.

### 12.5 Research still needed (before or during ideation)

1. **Interviews.** 5–8 with multi-branch owners and 3–5 with ops, finance and branch staff, split across Egypt and KSA. Use `.claude/skills/brand-discovery/references/interview-guide.md`. Include at least one churned or rejected prospect if any exist.
2. **Vocabulary capture.** How owners name cash shortages, handovers and closing, per market.
3. **Name checks.** Arabic reading test with native speakers in Egypt and KSA; trademark and domain search.
4. **Pricing pages.** Jisr, Bayzat, ZenHR, Daftra and Foodics pricing pages for local price anchors (not fetched).

---

## 13. Sources and research references

### 13.1 Work Pulse repository (read-only, `~/RubymineProjects/WorkPulse`, `main` @ `c59055c0`, read 2026-12-15)

**Documents:**

- `CLAUDE.md`: architecture, philosophy, business rules, UI principles
- `docs/architecture/module-boundaries.md`: six-domain model
- `docs/adr_till_accounting_domain.md`, `docs/adr_platform_admin_identity.md`, `docs/adr_api_contract_and_clients.md`, `docs/adr_otp_verification.md`
- `docs/api/openapi.yaml`: API coverage
- `docs/till_handover_uat.md`, `docs/quality/deferred-bugs.md`, `docs/durable_audit_operations.md`
- `memory/MEMORY.md`, `memory/theme_light_dark_system.md`

**Code and data:**

- `app/models/`, `app/controllers/{admin,api/v1,finance,inventory,laundry,performance}/`, `app/services/attendance/`
- `app/models/service.rb`, `app/models/business.rb`, `app/models/organization_access/permission_role.rb`
- `config/locales/en.yml`, `db/schema.rb`, `db/seeds.rb`, `public/manifest.json`
- `clients/api-client/README.md`
- Git history: commit counts by month, file churn by area (2026)

### 13.2 Competitor websites (official, fetched 2026-12-15)

- Odoo: https://www.odoo.com/ , https://www.odoo.com/pricing
- Zoho One: https://www.zoho.com/one/ , https://www.zoho.com/one/pricing.html (served in Arabic)
- Zoho People: https://www.zoho.com/people/ (served in Arabic)
- BambooHR: https://www.bamboohr.com/ , https://www.bamboohr.com/pricing/
- Factorial: https://factorial.com/ , https://factorial.com/pricing (redirected from factorialhr.com)
- Connecteam: https://connecteam.com/ , https://connecteam.com/pricing/
- Deputy: https://www.deputy.com/ , https://www.deputy.com/pricing
- Jisr: https://www.jisr.net/en
- Bayzat: https://www.bayzat.com/
- ZenHR: https://www.zenhr.com/en
- Daftra: https://www.daftra.com/en/
- Fresha: https://www.fresha.com/for-business
- Foodics: https://www.foodics.com/

Caveats:

- The visual-design notes are inferred from page text and markup, not from screenshots.
- Some prices render with JavaScript and were not captured.
- Connecteam's primary hero line was ambiguous in the fetched text.

### 13.3 Market data (searched 2026-12-15)

- Qoyod, *Saudi SMEs 2026* report: https://www.qoyod.com/en/reports/saudi-smes-2026/ and https://www.qoyod.com/wp-content/uploads/2026/06/qoyod-sme-report-2026-en.pdf
- Monsha'at SME Monitor Q2 2025: https://www.monshaat.gov.sa/sites/default/files/2025-09/V5.0%20Monsha%27at%20SMEM%20Report%20-%20Q2-25.pdf
- Saudi Gazette, national SME strategy: https://saudigazette.com.sa/article/664588/saudi-arabia/saudi-arabia-approves-sme-strategy-targeting-500000-jobs-35-gdp-contribution
- OECD, *SME and Entrepreneurship Policy in Egypt*: https://www.oecd.org/en/publications/sme-and-entrepreneurship-policy-in-egypt_195d9c43-en/full-report/overall-assessment-and-recommendations_99e00bc1.html
- OECD, *Informality and Structural Transformation in Egypt, Iraq and Jordan*: https://oecd.org/en/publications/informality-and-structural-transformation-in-egypt-iraq-and-jordan_efb16d0b-en/full-report/component-6.html
- World Bank, *Addressing Informality in Egypt*: https://documents1.worldbank.org/curated/en/779581623736141580/pdf/Addressing-Informality-in-Egypt.pdf
- ERF working paper on Egyptian MSMEs (2025): https://erf.org.eg/app/uploads/2025/02/1739441238_471_690380_1772.pdf
- Deep Market Insights, Saudi professional beauty services (commercial estimate, low confidence): https://deepmarketinsights.com/vista/insights/professional-beauty-services-market/saudi-arabia
- poidata.io, beauty salon directory count in Saudi Arabia (directory, not official): https://poidata.io/report/beauty-salon/saudi-arabia

---

## Sign-off

Discovery accepted by: *(pending owner review)*

Recommended next phase: **Brand Ideation**. Start only after decisions D1–D6 and, ideally, after the first round of interviews.
