# Blind-reading test: does symbol A read as ع?

> **Status: refined A approved for testing by the owner (2026-12-15). NOT RUN yet. No results collected.**
> **Update 2026-12-15:** the owner also approved logo **v1.0** for testing. Its symbol is the bolder successor of refined A. Test v1 using the cards in `../../logo-v1/testing/blind-reading-cards-v1.html` (same card codes), and write “v1” in the notes column. Until the results table at the end is filled in from real sessions,
> nobody should describe the Arabic reading as validated. The designer's own reading and the font comparison are not evidence.

## Question

Do native Arabic readers, **unprompted**, read the mirrored symbol A as the letter **ع**?
Secondary questions:
- Does the LTR form read as **3**?
- Does the Arabic lockup read as **عصب**?
- Is anything misread, especially **غ** (a node taken as a dot) or the Latin **ε / Ɛ**?

## Participants (minimum 5; 6 recommended)

- At least **2 from Egypt** and **2 from Saudi Arabia**; the sixth from either country.
- Arabic is their first language and they read it daily.
- Mix the groups: at least one person over 40, and at least one person who doesn't use Arabizi (Franco-Arabic) in chats. Arabizi users already know 3 = ع, so they may be primed.
- **Exclude:** anyone who has seen 3asb material, the team, designers on the project, and their families.
- Ideal: people from the target audience (branch owners, managers, salon staff).

## Materials

- `blind-reading-test.html`: cards K0–K6, one per page. Print the cards on A5 or show them full-screen on a phone or tablet.
  The last page is the facilitator key: **remove it** from the participant set.
- `blind-reading-results.csv`: one row per participant per card.
- A timer (phone stopwatch).

## Procedure (about 5 minutes per person)

1. **Consent and framing** (say exactly this, nothing about logos, brands, letters or numbers):
   - AR: «هوريك شوية أشكال، واحد ورا التاني. قول لي أول حاجة تيجي في بالك لما تشوف كل شكل. مفيش إجابة صح أو غلط.»
     (Saudi: «بأوريك كم شكل، واحد بعد الثاني. قل لي أول شي يجي في بالك لما تشوف كل شكل. ما فيه جواب صح أو غلط.»)
   - EN gloss: "I'll show you some shapes one at a time. Tell me the first thing that comes to mind. There are no right or wrong answers."
2. **K0** is the warm-up card (a real ق). It teaches the task. Don't record it as data.
3. **K1, the key card.** Show it, start the timer, and ask only «إيه ده؟» / «وش هذا؟» ("What is this?").
   Write down the **first answer word for word**. If they say only "a shape" or "a logo", you may ask once: «لو ده حرف أو رقم، يبقى إيه؟» / «لو كان حرف أو رقم، وش يكون؟»
   ("If this were a letter or a number, what would it be?"). Mark `needed_prompt = yes`.
4. **K2** (the same symbol at 24 and 16 px, actual size, held at reading distance) and **K3** (the app icon): same question.
5. **K4**: «اقرأ الكلمة دي بصوت عالي» / «اقرأ هالكلمة بصوت عالي» ("Read this word aloud.").
6. **K5** (the LTR form): same question as K1.
7. **K6** (alternative C, for comparison only): same question.
8. **Debrief, only at the end:** you may now explain the idea. Note any spontaneous reaction ("oh, it's 3 and ع!") under `notes`. It doesn't count toward the blind result.

**Don't:**
- say "letter", "number", "ع", "3", "Arabic" or "logo" before a card is answered
- correct, nod or react
- show two cards at once
- go back to an earlier card

## Coding `coded_reading`

`ع` · `غ` · `3` · `ε` (Latin epsilon or "reversed 3") · `other` (write what) · `none` (no reading).

## Decision rule (proposed; agree before running)

| Result on K1 (unprompted plus one prompt) | Meaning |
|---|---|
| ≥ 4 of 5 (or 5 of 6) read **ع**, and none read **غ** | The Arabic reading holds; proceed with A |
| 3 of 5 read ع, or any **غ** reading | Refine the head node (smaller, or merged into the stroke end) and retest |
| ≤ 2 of 5 read ع | The ع reading fails for A; consider C or D (K6 gives a first signal) |

Also check K2 (16 and 24 px). If ع reading drops there but holds on K1, the small-size cut needs work, not the concept.

## Results

| Participant | Country | K1 | K2 | K3 | K4 (word read) | K5 | K6 | Notes |
|---|---|---|---|---|---|---|---|---|
| P01 | | | | | | | | |
| P02 | | | | | | | | |
| P03 | | | | | | | | |
| P04 | | | | | | | | |
| P05 | | | | | | | | |
| P06 | | | | | | | | |

**Summary:** *(not yet collected)*
