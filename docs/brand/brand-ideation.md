# 3asb Brand Ideation: three visual identity concepts

| | |
|---|---|
| **Date** | 2026-12-15 |
| **Status** | **Direction approved: Concept 1, Khatm (owner, 2026-12-15).** Nothing else is final. No logo, colour, typeface or asset in this document is approved. |
| **Approved input** | Creative direction **A: Modern & Friendly** (owner, 2026-12-15) |
| **Inputs used** | `docs/brand/brand-discovery.md` (draft), `docs/brand/00-visual-inspiration.md` (non-binding), the owner's brief for direction A |
| **Skills used** | `brand-ideation` (mood directions, "what it rejects", narrative), `brandkit` (board structure and image-generation prompts), `frontend-design` and `brand-identity/references/contrast-and-accessibility.md` (palette discipline and contrast checks) |
| **Concept boards** | [`ideation-boards.html`](ideation-boards.html): open it in a browser. Code-drawn explorations, labelled as such. |

---

## 0. Ground rules for this round

- **The name is fixed.** The `brand-ideation` skill's naming stage was skipped on purpose. **Update 2026-12-15: the owner confirmed the Arabic spelling as عصب.** Pronunciation guidance and trademark and domain checks are still open (Discovery Q3). The boards were drawn while the spelling was still a placeholder; it is now confirmed.
- **Direction A shapes the voice; discovery shapes the substance.** Discovery recommended a "calm, exact" personality. Direction A makes it friendly. I've reconciled the two as **friendly on the surface, exact underneath**: warm language and shapes, with numbers and records that never feel casual. All three concepts keep that balance, in different proportions.
- **Discovery decisions D1–D6 are still open.** The most important is D1: the brand promise against the frozen API. The concepts are built so that none promises a feature the first React release can't show (see each concept's risks).
- **Staying clear of Miro.** [F] Miro's signature colour is a yellow around **#FFD02F**, paired with navy **#050038** and blue **#4262FF**, according to secondary sources (section 7). Its brand system casts yellow as the "central protagonist". So all three concepts follow these rules:
  - **No blue or navy anywhere.** That removes Miro's exact pairing.
  - **Each yellow sits measurably away from Miro's.** It shifts towards saffron or marigold (CIE ΔE 19–29 from #FFD02F; ΔE above 10 is clearly visible side by side).
  - **No sticky notes, sticky-note colours or zigzag strokes.**
  - **No app icon that is a yellow rounded square with a black glyph.**
- **One shared idea, three treatments.** The Arabizi **"3" is a mirrored ع**. The name already contains a bridge between the two scripts. Each concept builds its symbol on that bridge in a different way, so whichever you choose, Arabic and English are joined from the very first mark.

---

## Concept 1: **Khatm (ختم): "Everything adds up"**

### 1. Central idea
The friendly seal of approval. In every Arab business a stamp (**ختم**) means something is checked, accepted and official. 3asb turns that bureaucratic object into a happy, modern one: the satisfying *thump* when a shift is closed, a handover accepted, a stock count confirmed. **Accountability, made friendly.** It comes straight from the product's real differentiator, the audit-first design and the accepted custody chain (Discovery §2.6).

### 2. Personality expression
| Trait | How it shows |
|---|---|
| Friendly, never childish | Round seals, cheerful check moments, warm saffron. No mascots. |
| Smart and intuitive | Receipt-style summaries: one clear total, one clear status |
| Modern, tech-driven | Crisp geometry and live "stamped" states in the product |
| Confident, not corporate | Plain verbs on buttons: "Accept handover", "Close the day" |
| Simple | One highlight colour, one stamp colour, lots of white |

**Voice:** encouraging and exact. Copy examples:
- EN: "Handover accepted. Ahmed now holds 2,450 SAR."
- AR: "تم استلام العهدة. أحمد معاه دلوقتي ٢٬٤٥٠ ج.م"

### 3. Logo direction and symbol ideas (sketch level, not a logo)
- **The seal:** a round stamp whose inner glyph reads **3** in LTR contexts and, mirrored, **ع** in RTL contexts. One symbol with two readings, so the Arabic and English lockups share it.
- **The check-stamp:** a rounded seal with a small check built into the counter of the 3/ع.
- **Wordmark:** lowercase **3asb** in a sturdy grotesk; Arabic form in a matched Kufi-leaning sans. The "3" may sit slightly heavier, like a stamped character.
- **Reject:** fake official crests, government-seal clichés, distressed grunge textures.

### 4. Colour palette (candidates; contrast computed 2026-12-15)
| Role | Name | HEX | Rationale |
|---|---|---|---|
| Primary | **Saffron** | `#FFAD14` | Highlighter and receipt-paper warmth; ΔE 19.5 from Miro yellow |
| Primary | **Ink** | `#1C1A17` | Warm black, like stamp-pad and receipt ink |
| Surface | **Paper** | `#FFFFFF` | Most of the UI: clean, not cream (avoids the generic "AI cream" look) |
| Surface | **Receipt** | `#F7F3EA` | Only for receipt and summary cards |
| Accent | **Ledger Green** | `#1E7A50` | The "approved" stamp ink; success |
| Accent | **Brick** | `#B9402A` | Shortage or "needs attention" stamp; error and warning (from your inspiration list) |
| Neutral | **Graphite** | `#6A655E` | Secondary text |
| Text-safe variant | **Saffron Deep** | `#8A5A00` | Saffron-family text and links on white |

Contrast (WCAG 2.1):
- Ink on Saffron: 9.3:1 (AAA)
- Ink on Paper: 17.4:1
- Ledger Green on Paper: 5.3:1 (AA)
- Brick on Paper: 5.5:1 (AA)
- Graphite on Paper: 5.8:1 (AA)
- Saffron Deep on Paper: 5.9:1 (AA)
- **Saffron on Paper: 1.7:1. Never use Saffron as text.**

Colour-blindness note: Ledger Green and Brick must always come with an icon or label (✓ / !), never colour alone.

### 5. Typography direction (Arabic + English, candidates only)
- **Direction:** one family designed for both scripts, so Arabic and Latin share weight and rhythm. Tabular numerals for every amount.
- **Candidate:** **Readex Pro**, an Arabic + Latin variable family on Google Fonts. It's friendly and geometric and has a width axis.
- **Optional receipt accent:** IBM Plex Sans Arabic / IBM Plex Mono, for amounts only.
- **Verify in Brand Identity:** licence (OFL expected), Arabic-Indic numerals, Egyptian and Gulf usage.
- **Avoid:** serif display. Avoid all-caps labels and monospace for general UI labels (the `frontend-design` skill flags both as generic tells).

### 6. Shapes, patterns, iconography, graphic language
- **Core shapes:** circle (seal), rounded rectangle (receipt card), the tear-off zigzag edge, used only on receipt summaries.
- **Pattern:** a light repeat of small seals and check-marks, like a stamped page, for marketing backgrounds only.
- **Icons:** 2px rounded outline on a 24px grid. "Done" states get a filled seal badge.
- **Motion:** one signature moment, the *stamp*: a quick scale-down with a soft settle when something is accepted. It respects reduced-motion settings.

### 7. Photography and illustration
- **Photography:** real branch moments at counter level. Hands passing a cash bag, a cashier smiling at a closed day, a salon at 2 a.m. closing time. Natural light, warm white balance, no stock-office scenes.
- **Illustration:** flat objects (drawer, receipt, keys, towels, boxes) with one saffron highlight and one stamp. No people characters.

### 8. Sample applications
- **Website:**
  - Hero: a large receipt that "prints" the line *Everything adds up / كله محسوب*.
  - The seal stamps it once on load. That's the only animation on the page.
  - Sections read like receipt lines (People · Cash · Stock), each with a stamped status.
- **SaaS dashboard:**
  - White workspace, Ink text.
  - "Today's close" receipt cards per branch, stamped ✓ (Ledger Green) or ! (Brick).
  - Saffron marks only the one thing that needs action now.
- **Mobile app:**
  - Employee punch-in ends with a big friendly seal: "You're in. 09:02, Branch Maadi".
  - Handover acceptance is a two-step "check, then stamp".
- **Social:**
  - Before/after receipt cards ("Friday close: 3 branches, 0 shortages").
  - Arabic-first carousels with a stamped key number.

### 9. Strengths, weaknesses, risks
- **Strengths:**
  - It is the most true to the product (accountability, custody, close of day).
  - It's culturally native: everyone knows the ختم.
  - It's clearly un-Miro: no blue, no sticky notes, a different metaphor.
- **Weaknesses:**
  - It's the least "tech-forward" of the three, because stamps and receipts are old objects.
  - Its friendliness depends on careful execution.
- **Risks:**
  - It can slide into "government paperwork" if the seal looks official rather than playful.
  - Receipt and money imagery leans on cash features the first React release can't show (D1). Use the *seal* in workforce flows (punch, shift, approvals) first.

---

## Concept 2: **Lights On (كل الفروع قدام عينك): "Every branch, in sight"**

### 1. Central idea
The owner's night view. Each branch is a light on a calm, dark map. When a branch opens, its light comes on. When something needs attention, it glows warmer. The brand is about **seeing everything from anywhere**: visibility, presence, the pulse of a business that runs across many locations and late hours. It extends the product's dark-by-default UI (Discovery §2.2) and its multi-branch core.

### 2. Personality expression
| Trait | How it shows |
|---|---|
| Friendly, never childish | Warm lamplight rather than cold neon; rounded nodes; gentle copy |
| Smart and intuitive | Status at a glance: lit, dim or glowing |
| Modern, tech-driven | Dark-first product, live data, precise grid |
| Confident, not corporate | Sparse, quiet layouts with one bright point |
| Simple | One idea per screen: what's on, what needs you |

**Voice:** calm and reassuring. Copy examples:
- EN: "All 6 branches are open. Nasr City needs you."
- AR: "الستة فروع شغالين. فرع مدينة نصر محتاجك."

### 3. Logo direction and symbol ideas (sketch level)
- **The lit node:** a rounded-square "branch" holding a single warm dot. The 3/ع glyph is drawn as a path that links dots, like branches on a map.
- **Constellation:** three dots joined by one continuous stroke that reads as 3 left-to-right and ع right-to-left.
- **Wordmark:** geometric lowercase **3asb** with a dot-like counter, and a matched Arabic geometric form.
- **Reject:** network/node clichés (globe and nodes), neon cyberpunk, radar and security imagery (surveillance risk, Discovery §12.4).

### 4. Colour palette (candidates)
| Role | Name | HEX | Rationale |
|---|---|---|---|
| Base (dark) | **Asphalt** | `#1E1D1B` | Warm graphite night. Deliberately *not* navy, to stay away from Miro |
| Base (dark, raised) | **Asphalt +1** | `#2A2926` | Cards and panels in dark mode |
| Primary | **Sodium** | `#FFA62B` | Streetlamp amber, the "light on"; ΔE 25 from Miro yellow |
| Accent | **Ember** | `#FF6A3D` | Needs attention (dark mode) |
| Accent | **Mint** | `#3BD39E` | All good (dark mode) |
| Neutral | **Fog** | `#D9D6CF` | Text on dark |
| Base (light mode) | **Day** | `#F6F5F2` | Light-mode surface |
| Text-safe variant | **Ember Deep** | `#C2410C` | Attention text in light mode |

Contrast:
- On Asphalt:
  - Sodium: 8.6:1 (AAA)
  - Fog: 11.6:1
  - Mint: 8.8:1
  - Ember: 5.9:1 (AA)
- Asphalt on Sodium: 8.6:1
- On Day:
  - Asphalt: 15.5:1
  - Ember Deep: 4.75:1 (AA)
- **Ember on Day: 2.6:1. Don't use it as text in light mode.**

### 5. Typography direction (candidates)
- **Direction:** a geometric display face with strong numerals, and a quiet, dense UI face for data.
- **Display candidate:** **Alexandria**, an Arabic + Latin geometric family on Google Fonts.
- **UI and data candidate:** **IBM Plex Sans Arabic + IBM Plex Sans**.
- **Verify** licences and glyph coverage in Brand Identity.

### 6. Shapes, patterns, iconography, graphic language
- **Core shapes:** dot, rounded square (branch), thin connecting line.
- **Pattern:** a dot grid where a few dots are lit. The number lit can carry real meaning (for example, branches open).
- **Icons:** 1.75px outline with a small filled "light" dot for active states.
- **Motion:** one signature moment, lights coming on one by one at dashboard load.

### 7. Photography and illustration
- **Photography:** branches at dusk and night, with shopfronts lit, warm interior light and quiet streets. People seen through glass, mid-work.
- **Illustration:** almost none. Data is the illustration: maps, dots, timelines.

### 8. Sample applications
- **Website:**
  - Dark hero with an abstract city of dots.
  - Six lights come on and the headline reads *Every branch, in sight / كل فروعك قدام عينك*.
- **SaaS dashboard:**
  - Dark by default (matches today's Work Pulse users).
  - The branch strip at the top shows a light per branch.
  - Cards for attendance now, shifts and requests. Sodium marks only live items.
- **Mobile app:**
  - Punch-in screen: a big lamp that turns on when you're inside the geofence.
  - The owner's "tonight" view lists branches as lights.
- **Social:**
  - Night photography with a single overlaid light and one number ("02:47, last branch closed").

### 9. Strengths, weaknesses, risks
- **Strengths:**
  - It is the most modern and technology-driven of the three.
  - It continues the dark UI the current users know.
  - It fits the workforce-first release well (presence, shifts, attendance), which eases the D1 gap.
- **Weaknesses:**
  - It's the least warm-friendly of the three. Dark interfaces read serious.
  - Its dark-first identity is harder to use in print and in bright storefronts.
- **Risks:**
  - "Watching every branch" can read as surveillance. The copy must stay on visibility for the owner and fairness for staff.
  - Dark SaaS with one bright accent is itself a common pattern (`frontend-design` notes "near-black with a single bright accent" as a default look). The warm Asphalt and the meaningful lights must carry the distinction.

---

## Concept 3: **Nuqta (نقطة): "Every shift fits"**

### 1. Central idea
Arabic calligraphy measures every letter in **nuqta**, the rhombic dot of the reed pen. 3asb takes that dot as its building block. Rhombus dots, quarter-circles and squares fit together into letters, icons, patterns and little scenes of teamwork. It's about **people and shifts fitting together**: the team, the schedule, the day. It is the most expressive and the most culturally rooted, with Arabic geometry as the source rather than a translation.

### 2. Personality expression
| Trait | How it shows |
|---|---|
| Friendly, never childish | Playful compositions from strict geometric rules; adult colour depth (date-brown ink, pomegranate) |
| Smart and intuitive | Shapes "snap" into place, just as shifts snap into a schedule |
| Modern, tech-driven | Modular system that's easy to animate and generate |
| Confident, distinctive | The most ownable look of the three: Arabic-rooted geometry |
| Simple | A small kit of shapes reused everywhere |

**Voice:** warm and team-centred. Copy examples:
- EN: "Thursday's shifts are all set. Everyone fits."
- AR: "ورديات الخميس جاهزة. كل واحد في مكانه."

### 3. Logo direction and symbol ideas (sketch level)
- **Nuqta-built 3/ع:** the shared glyph is constructed from three rhombus dots and one curve, following calligraphic proportion.
- **The single nuqta:** one rhombus dot as the smallest brand unit, used for the favicon, the loader and bullet points.
- **Wordmark:** **3asb** in a geometric Kufi-inspired Latin. The Arabic form is drawn on the same grid so the two lockups feel like siblings.
- **Reject:** ornamental arabesque, mosque or heritage clichés, children's-app blobs, Miro-like multicolour sticky shapes.

### 4. Colour palette (candidates)
| Role | Name | HEX | Rationale |
|---|---|---|---|
| Primary | **Marigold** | `#FF9E1B` | Deepest, most orange yellow of the three; ΔE 28.5 from Miro |
| Primary | **Date Ink** | `#261D16` | Brown-black of dates and ink; warmer than plain black |
| Surface | **Paper** | `#FFFFFF` | Product UI |
| Surface | **Sand** | `#F3E7D3` | Marketing surfaces, illustration ground |
| Accent | **Pomegranate** | `#C42D55` | Expressive accent; error |
| Accent | **Teal** | `#0E7F76` | Calm accent; success |
| Tint | **Mist** | `#E9F2F0` | Soft teal background for info states |
| Text-safe variant | **Marigold Deep** | `#8F4E00` | Marigold-family text |

Contrast:
- Date Ink on Marigold: 8.0:1 (AAA)
- Date Ink on Sand: 13.5:1
- Pomegranate on Paper: 5.45:1 (AA)
- Teal on Paper: 4.9:1 (AA)
- Teal Deep `#0B6E66` on Mist: 5.4:1 (AA)
- Marigold Deep on Paper: 6.45:1 (AA)
- **Marigold on Paper: 2.1:1. Not for text.**
- **Teal on Mist: 4.3:1. Large text only.**

### 5. Typography direction (candidates)
- **Direction:** a geometric Kufi-style display for brand moments, and a soft, highly legible sans for the product.
- **Display candidate:** **Reem Kufi**, an Arabic + Latin geometric Kufi on Google Fonts.
- **UI candidate:** **Tajawal**, Arabic + Latin, on Google Fonts.
- **Check in Brand Identity:** whether the display face holds up at small sizes, and licence terms.

### 6. Shapes, patterns, iconography, graphic language
- **Core shapes:**
  - rhombus dot
  - quarter-circle
  - half-circle
  - square
  - all on one modular grid derived from the dot's size
- **Pattern:** tessellated dots and quarter-circles, suggesting a weekly schedule or a kufic tile.
- **Icons:** filled geometric icons built from the same kit, for a bold, friendly read at small sizes.
- **Motion:** one signature moment, shapes sliding and snapping into place when a schedule is published.

### 7. Photography and illustration
- **Illustration-led:** abstract teams made of shapes (no faces), schedules as colourful tile walls.
- **Photography (secondary):** bright, candid team moments in branches, cropped tightly, with a shape overlay.

### 8. Sample applications
- **Website:**
  - Hero: a wall of tiles assembling into the 3/ع mark.
  - Headline: *Every shift fits / كل وردية في مكانها*.
- **SaaS dashboard:**
  - White workspace.
  - The schedule view uses the shape kit as colour-coded shift blocks.
  - Marigold marks the current day.
- **Mobile app:**
  - The employee home shows "your week" as a row of tiles.
  - Requests are confirmed with a snapping animation.
- **Social:**
  - Tile illustrations per topic, and "shape of the week" templates in Arabic and English.

### 9. Strengths, weaknesses, risks
- **Strengths:**
  - It is the friendliest and most distinctive look of the three.
  - It's Arabic-rooted, which a Western brand can't easily copy.
  - It fits the workforce-first release (shifts and teams) well.
- **Weaknesses:**
  - It's the furthest from the product's money and accountability core.
  - It needs strong illustration craft, so it costs the most to produce and keep consistent.
- **Risks:**
  - Multicolour playful shapes are the territory *closest* to Miro's energy, and it can tip into childish.
  - A calligraphy concept needs a qualified Arabic type designer to avoid getting the proportions wrong.

---

## Comparison

| | **1. Khatm (ختم)** | **2. Lights On** | **3. Nuqta (نقطة)** |
|---|---|---|---|
| Strategic idea | Accountability, made friendly | Visibility across branches | People and shifts fitting together |
| Ties to the product's differentiator (Discovery §11) | **Strongest** (custody, close, audit) | Strong (multi-branch, live presence) | Moderate (workforce, scheduling) |
| Fits the first React release, workforce only (D1) | Medium: the seal works for punch, shift, approval | **High** | **High** |
| Friendliness | Medium-high | Medium | **Highest** |
| Modern and tech feel | Medium | **Highest** | High |
| Arabic-first strength | High (the ختم is universal) | Medium (script-neutral) | **Highest** (calligraphic system) |
| Distance from Miro | **Largest** (no blue, no stickies, different metaphor) | Large | Smallest (playful multicolour) |
| Mode | Light-first | **Dark-first** | Light-first |
| Yellow's role | Highlight (marks what matters) | Light point (shows what's live) | Building block (fills shapes) |
| Production cost | Low-medium | Low | **High** (illustration system) |
| Main risk | Feels bureaucratic | Feels like surveillance or generic dark SaaS | Feels childish or Miro-adjacent |

## Recommendation: **Concept 1, Khatm**, borrowing Lights On's dark mode

[I] **Why Khatm:**

1. **It's the only concept that turns the product's real advantage into the brand.** The real advantage is that every step is accepted, recorded and traceable (Discovery §2.6, §11). Competitors lead with "all-in-one" and AI. 3asb would lead with the satisfying moment of *done and accounted for*.
2. **It keeps direction A without losing trust.** It's friendly in tone and form, but a seal still means "this is correct". That matters for a product that handles payroll and cash.
3. **It's the clearest distance from Miro** and from the regional HR players: Bayzat is purple, ZenHR blue and teal, BambooHR dark green. Khatm's green is a small "approved" accent, never the brand colour.
4. **It's native in both languages.** The ختم needs no translation in Egypt or the Gulf, and "Everything adds up" works in English.
5. **It's affordable to execute.** One symbol, one highlight, one stamp moment.

**What to borrow:**
- **From Lights On:** its warm dark palette (Asphalt + Saffron) as the **dark theme** of the dashboard. Current Work Pulse users work in dark mode by default, so 3asb keeps that comfort.
- **From Nuqta:** the idea of building the 3/ع glyph on a calligraphic grid, as a craft detail. Its playful multicolour system is not borrowed.

**Conditions before Brand Identity starts:**
- ~~Confirm the Arabic spelling of the name (Q3).~~ Done: عصب (owner, 2026-12-15).
- Decide D1, which controls how much cash and receipt imagery is honest at launch.
- Run a quick reaction test of the three boards with 5–8 owners and branch staff in Egypt and KSA.

**If you prefer a different concept:**
- **Lights On** is the safer choice if a tech-forward look matters most.
- **Nuqta** is the bolder choice if being the most distinctive and friendly look in the market matters most. Budget for an Arabic type designer.

---

## Narrative angles (per the `brand-ideation` skill, stage 4)

| Concept | Narrative shape | Opening line (draft) |
|---|---|---|
| Khatm | Frustration story: the shortage nobody could explain | EN "The drawer was short again, and nobody knew why. That's where 3asb started." / AR "الدرج ناقص تاني، ومحدش عارف ليه. من هنا بدأت عصب." |
| Lights On | Vision story: run every branch as if you were there | EN "Six branches. One owner. Every light in sight." / AR "ست فروع. صاحب واحد. وكل فرع قدام عينك." |
| Nuqta | Heritage-refreshed story: the dot that measures everything | EN "In Arabic script, everything starts with a dot. So does a good team." / AR "في الخط العربي كل حرف بيبدأ بنقطة. والفريق الكويس كمان." |

Arabic lines are drafts in Egyptian Arabic. They need review by a native copywriter for each market, and a Gulf version.

---

## Concept boards

- **Rendered boards:** [`ideation-boards.html`](ideation-boards.html). There is one 3×3 board per concept, following the `brandkit` structure: cover, glyph idea, dashboard, essence, colour, type, mobile, image direction, system detail.
  - Everything on them is code-drawn placeholder work, labelled **"Exploration — not a final asset"**.
  - Typefaces load from Google Fonts when opened online. Offline, system fonts substitute.
- **Image-generation prompts:** the `brandkit` skill writes prompts for an image tool. Claude Code cannot generate images, so ready-to-paste prompts are below for ChatGPT Images or a similar tool. Any output is an exploration, not an asset.

<details><summary>brandkit prompt: Concept 1, Khatm</summary>

Create a premium brand-kit overview image for "3asb" (Arabic placeholder: عصب). Identity mode: create from scratch (exploration only). Category: operations software for multi-branch service businesses in Egypt and the Gulf. Audience: business owners, branch staff. Personality: friendly, exact, modern, confident. Core metaphor: a friendly rubber stamp / seal of approval (ختم) on a receipt. Logo idea: round seal whose inner glyph reads "3" and, mirrored, the Arabic letter ع; not final. Canvas 16:10. Layout: 3×3 grid on a white presentation canvas with strong gutters. Panels: seal cover, 3↔ع mirror construction, light SaaS dashboard with stamped branch cards, tagline "Everything adds up / كله محسوب", colour swatches (saffron #FFAD14, ink #1C1A17, white, receipt #F7F3EA, ledger green #1E7A50, brick #B9402A), Arabic+Latin type specimen in a geometric sans, mobile punch-in screen with a big seal, warm counter-level branch photography, receipt card with tear edge and status chips. No blue, no sticky notes, no serif, no fake government crest. Sparse readable text, Arabic set right-to-left.
</details>

<details><summary>brandkit prompt: Concept 2, Lights On</summary>

Create a premium brand-kit overview image for "3asb" (Arabic placeholder: عصب). Exploration only. Category: operations software for multi-branch businesses. Core metaphor: branches as warm lights on a calm night map. Logo idea: rounded-square branch holding one warm dot; a single stroke linking three dots reading "3" left-to-right and ع right-to-left. Canvas 16:10, 3×3 grid on a warm graphite canvas (#1E1D1B). Panels: lit-node cover, constellation construction, dark dashboard with a branch light strip, tagline "Every branch, in sight / كل فروعك قدام عينك", swatches (sodium amber #FFA62B, asphalt #1E1D1B, ember #FF6A3D, mint #3BD39E, fog #D9D6CF), geometric Arabic+Latin type specimen, mobile punch-in lamp screen, dusk photography of lit shopfronts, dot-grid pattern with a few lit dots. No navy, no blue, no neon, no radar or surveillance imagery. Sparse readable text, Arabic right-to-left.
</details>

<details><summary>brandkit prompt: Concept 3, Nuqta</summary>

Create a premium brand-kit overview image for "3asb" (Arabic placeholder: عصب). Exploration only. Category: team and shift operations software for Arab businesses. Core metaphor: the calligraphic rhombus dot (nuqta) as a building block; shapes fitting together like shifts in a week. Logo idea: "3"/ع glyph constructed from three rhombus dots and one curve on a calligraphic grid. Canvas 16:10, 3×3 grid on white and sand (#F3E7D3). Panels: nuqta-built glyph cover, grid construction, light schedule view with geometric shift tiles, tagline "Every shift fits / كل وردية في مكانها", swatches (marigold #FF9E1B, date ink #261D16, sand, pomegranate #C42D55, teal #0E7F76, mist #E9F2F0), geometric Kufi Arabic+Latin specimen, mobile "your week" tiles, abstract faceless teams built from shapes, tessellated tile pattern. Adult, not childish. No sticky notes, no blue, no arabesque ornament. Arabic right-to-left.
</details>

---

## Open items carried into Brand Identity (after your approval)

1. Approve one concept, or a named combination.
2. ~~Confirm the Arabic spelling~~: confirmed as **عصب** (owner, 2026-12-15). Still open: a pronunciation guide for non-Arabic speakers, plus trademark and domain checks (Discovery Q3).
3. Decide Discovery D1 (the promise versus the frozen API) and D2 (launch market). They change copy and imagery.
4. Run a reaction test of the three boards with owners and staff in Egypt and KSA. Without it, this recommendation rests on desk reasoning only.
5. In Brand Identity:
   - Verify typeface licences and Arabic numeral support.
   - Finalise tokens with full light and dark contrast checks.
   - Run a colour-blindness simulation.
   - Run a trademark check on any symbol.

---

## Sources (this round)

- Contrast ratios and ΔE: computed locally with the WCAG 2.1 relative-luminance formula and CIE76 ΔE, 2026-12-15.
- Miro colours (secondary sources, not Miro's official brand page):
  - https://mobbin.com/colors/brand/miro
  - https://www.shadcn.io/design/miro
- Miro's own write-up of its identity (yellow as "central protagonist"): https://miro.com/blog/miro-vis/
- Competitor colour notes: `docs/brand/brand-discovery.md` §4 (fetched 2026-12-15).

Sign-off: **Concept 1, Khatm (ختم), approved by the owner on 2026-12-15** as the direction for Brand Identity, together with the recommended borrowings: Lights On's warm graphite dark mode and Nuqta's calligraphic grid as a craft detail. This approves a direction, not a finished identity. Logo, final tokens and typefaces are still to be designed and approved in Brand Identity. The open items above still apply.
