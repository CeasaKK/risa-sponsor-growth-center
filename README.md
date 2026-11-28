# Sponsor Growth Center

RISA Labs Growth APM assignment, **Challenge B: Sponsorship Growth**. Submitted by **Aryan Malhotra**, IIT Kharagpur.

The submission has three parts:

1. **Three-slide strategy PDF** (`strategy/RISA_Growth_APM_Aryan_Malhotra.pdf`)
2. **Working product**, this repo: an analytics dashboard, a campaign and task manager, and an embedded AI growth analyst, all running on the RISA sponsor dataset
3. **This README**: research, assumptions, calculations, data sources, prioritisation framework, setup, tools, testing and known limitations

**Live demo:** https://risa-sponsor-growth-center-six.vercel.app

**Code:** https://github.com/CeasaKK/risa-sponsor-growth-center

---

## 1. The decision in one paragraph

Last edition (the RISA dataset, fictional CampusFest 2025) confirmed 24 partnerships worth ₹22.4 lakh, of which ₹20.0 lakh were cash deals. **All 24 came from warm channels** (introductions, creator referrals, the inbound form), even though those channels were only 44 of the 180 brands touched. Cold email, LinkedIn and dormant revival touched 148 brands, produced 24 meetings and 33 deals, and **closed none**. The plan for the Bengaluru edition is therefore to move almost all effort into warm paths, add one high-variance anchor bet to raise deal size, and protect the actual goal, **cash collected before the festival**, with advance-payment terms.

**Target:** ₹35 lakh cash collected (base case, 1.75× last edition), ₹90 lakh stretch (4.5×).

---

## 2. City choice: Bengaluru

| Reason | Evidence | Source |
|---|---|---|
| Sponsor density | 33% of India's startup funding in FY26, about $3.9B of $11.7B | Tracxn India Tech Annual Funding Report 2026, via [Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/bengaluru-accounts-for-33-of-total-startup-funding-in-fy26-3960896) |
| Consumer brands | 342 funded D2C deals worth $3.4B (2015 to Q1 2026); Delhi NCR 434, Mumbai 362 | Inc42 Datalabs D2C 3.0 Report 2026, via [Inc42](https://inc42.com/buzz/delhi-ncr-emerges-as-indias-top-d2c-hub/) |
| Audience sponsors want | Bengaluru Urban has 880 colleges, the most of any district in India | AISHE 2018-19, via [Deccan Herald](https://www.deccanherald.com/india/karnataka/bengaluru/bengaluru-urban-tops-for-maximum-colleges-in-country-765335.html) |
| Precedent | Bengaluru college fests already run with corporate sponsors (beverage, telecom, real estate) | [DNA](https://dnaindia.com/bangalore/report-big-bucks-brands-give-campus-fests-in-bangalore-corporate-touch-1427361/amp) |

Delhi NCR has more D2C deals, but Bengaluru combines consumer brands with the densest funded-startup base, which matters for the anchor bet (funded brands with Gen Z marketing budgets).

---

## 3. What the data says (sourced facts)

All figures below are computed by `lib/analytics.ts` and independently by `strategy/explore_dataset.py` (Python, straight from the xlsx). The two agree exactly, and `tests/analytics.test.ts` enforces it.

**Data handling rules applied** (from the dataset's Read me):

- A selected date means the end of that day in IST.
- Histories are full-state versions, so we take the latest version on or before the cutoff and never sum them.
- Duplicate rows with the same stable ID are import retries. We removed them once at load: 3 interactions, 1 qualification version and 2 opportunity versions.
- Populations are kept separate: attempts, contacts, responding brands, qualified brands, opportunities and confirmed partnerships.
- A positive reply is not qualification. Confirmed value is not cash. Activations are associations, not causal uplift.

**Snapshot at 20 Apr 2025 (end of data):**

| Metric | Value |
|---|---|
| Target brands / touched / responded / met | 180 / 180 / 109 / 60 |
| Qualified brands (goal 55, revised plan) | 60 |
| Opportunities / reached proposal | 58 / 46 |
| Confirmed partnerships (goal 28) | 24, ₹22.4L (₹20.0L cash, ₹2.4L in-kind) |
| Lost / withdrawn | 7 / 1 (O006 was confirmed, then withdrawn) |
| Open deals | 26, worth ₹14.4L proposed, all idle for 14+ days and none from warm channels |
| Cash received | not in the data |

**By channel:**

| Channel | Brands touched | Met | Reached proposal | Confirmed | Value |
|---|---|---|---|---|---|
| Warm Partner Introductions | 8 | 8 | 9 | 8 | ₹7.85L |
| Creator Network Referrals | 19 | 15 | 9 | 9 | ₹7.85L |
| Partner Interest Form (inbound) | 17 | 13 | 7 | 7 | ₹6.70L |
| Brand Discovery Email | 91 | 7 | 7 | 0 | 0 |
| Brand Leader LinkedIn | 37 | 10 | 8 | 0 | 0 |
| Past Conversation Revival | 20 | 7 | 6 | 0 | 0 |

Other observations:

- Confirmed deals averaged ₹93,333; the largest was ₹2L.
- Confirmed deals took 5 to 13 days from opportunity creation (mostly 10).
- Brand Discovery Email used 224 of 370 outreach attempts (61%).

---

## 4. Slide 1 model: how high we can aim

Funnel per bet: **prospects → meetings (conversations) → proposals → signed → cash collected**.

- `signed = prospects × meet% × proposal% × sign%`, as expected values, so fractions are fine
- `signed value = signed × average deal`
- `cash signed = signed value × cash share`. The cash share is 85% for warm and creator deals, 90% for inbound and outbound, and 100% for anchors. In 2025, in-kind was 10.7% of confirmed value.
- `cash collected = cash signed × collection rate before the fest`: 85% in the base case, 92% in the stretch

| Bet | Prospects | Meet / prop / sign (base) | Avg deal | Base collected | Stretch collected |
|---|---|---|---|---|---|
| Warm intro engine | 32 (stretch 45) | 85 / 80 / 70% | ₹95k | ₹10.45L | ₹23.69L |
| Creator referral bounty | 45 (65) | 70 / 55 / 75% | ₹88k | ₹8.26L | ₹19.44L |
| Anchor packages | 16 (24) | 50 / 50 / 30% | ₹8L (₹10L) | ₹8.16L | ₹26.72L |
| Inbound page + events | 40 (60) | 70 / 50 / 75% | ₹95k | ₹7.63L | ₹18.29L |
| Signal-based outbound | 80 (120) | 12 / 50 / 15% | ₹90k | ₹0.50L | ₹1.95L |
| **Total** | 213 (314) | | | **₹35.00L** | **₹90.09L** |

**Why these rates:** each one is a haircut on the observed 2025 rate for that channel.

| Channel | 2025 observed (meet / proposal / sign) | Base assumption |
|---|---|---|
| Warm intro | 100% / about 100% / 89% (8 of 9) | 85 / 80 / 70% |
| Creator referral | 79% / 60% / 100% (9 of 9 closed) | 70 / 55 / 75% |
| Inbound form | 76% / 54% / 100% (7 of 7) | 70 / 50 / 75% |
| Outbound | cold email had 7.7% meetings and 0 wins | 12% meetings; trigger-based lists should beat blasts, but sign% stays low |

The haircuts reflect that conversion falls as volume rises.

**Capacity check:**

- Base case: 104 meetings over 11 weeks across 3 closers is 3.2 meetings per closer per week. In 2025 it was 60 meetings, or 1.8 per closer per week.
- Stretch: 165 meetings needs 5.0 per closer per week, so it assumes a 4th closer from week 3.

**Assumptions, not data:**

- prospect volumes
- haircuts
- anchor deal size and odds (no deal above ₹2L exists in the data)
- cash share and collection rate
- confidence scores

Every assumption is a named constant in `strategy/model.py`. Run `python3 strategy/model.py` to reproduce the numbers.

---

## 5. Slide 2: prioritisation framework

**Score = expected base-case cash collected × confidence ÷ person-weeks of effort.** This is a RICE variant: reach and impact collapse into expected rupees, because the goal is a single number.

| Rank | Bet | Base cash | Confidence | Person-weeks | Budget | Score |
|---|---|---|---|---|---|---|
| 1 | Warm intro engine | ₹10.45L | 0.8 | 6 | ₹40k | 139k |
| 2 | Creator referral bounty (5% success fee, capped at ₹10k) | ₹8.26L | 0.7 | 5 | ₹1.5L | 116k |
| 3 | Inbound partner page + 3 ecosystem events | ₹7.63L | 0.6 | 4 | ₹80k | 114k |
| 4 | Category-exclusive anchor packages | ₹8.16L | 0.4 | 6 | ₹60k | 54k |
| 5 | Signal-based outbound (small test) | ₹0.50L | 0.3 | 3 | ₹15k | 5k |

Total budget is ₹3.45L.

- **Double down:** bets 1 and 2.
- **Deliberate high-variance bet:** bet 4. Most of the gap between base and stretch comes from it.
- **Deprioritised or rejected:**
  - bulk cold email (0 of 91)
  - dormant revival and LinkedIn mass DMs (0 lasting wins across 57 brands)
  - counting in-kind barter as revenue
  - paid ads aimed at sponsors
- **Cross-cutting rule:** 50% advance on signing and an invoice within 3 days, because the target is cash, not confirmations.

---

## 6. Slide 3: thresholds, as coded in the product

Campaign verdicts in the app use `RULES` in `lib/analytics.ts`:

- **Minimum evidence:** at least 15 brands touched or at least 5 confirmed before judging. Otherwise the verdict is TOO EARLY.
- **SCALE:** touch-to-confirm of 25% or more, or a closed-deal win rate of 60% or more with at least 3 wins.
- **STOP:** at least 30 brands touched, a meeting rate under 15%, and 0 confirmed.
- **CHANGE:** 0 confirmed, or at least 3 open deals with no stage change for 14 days or more.
- **HOLD:** anything between these thresholds.

On the 2025 data these rules return the following verdicts:

- Brand Discovery Email: **STOP**
- LinkedIn and Revival: **CHANGE** (meetings happen, deals stall)
- Warm introductions, Creator referrals and Inbound form: **SCALE**

Replaying snapshots week by week shows when each call would have been visible. For example, cold email is already STOP by mid-February.

---

## 7. The product

### What it does

| Assignment requirement | Where |
|---|---|
| Measure: full funnel, campaign KPIs, targets vs actuals, conversion, budgets, projections | **Overview** (funnel ribbon, targets, progress chart, weekly activity, channel mix), **Campaigns** (per-campaign funnel, rates, budget/spend, open pipeline) |
| Diagnose: winners, losers, bottlenecks, what changed | Rule-based verdict and reason on every campaign. Stale-deal radar. Snapshot selector replays any day without leaking later data. |
| Support decisions | SCALE / CHANGE / STOP chips, weighted pipeline that counts stale deals as zero, plan campaigns with budgets |
| Manage execution | **Tasks** (owner, due date, status, priority, linked campaign, overdue flag). Campaign create/edit. Pipeline edits (stage, values, owner, payments, interactions, qualification). New target versions. |
| Changes update analytics | Every edit is written to Postgres and all views recompute from the database. Opportunity and qualification edits are appended as new dated versions, so history stays intact. |
| AI analyst and copilot | Right-hand panel on every page (see below) |
| Keep original data available | **Data & changes** page: download the original xlsx, see the import de-duplication log and the audit trail, and use **Reset to original data** |

### The AI growth analyst

- **Grounded:**
  - Tool calling (Groq, `openai/gpt-oss-120b`; Gemini supported as a fallback) over 12 tools that query live database state: overview, funnel, campaign performance, opportunity list, entity lookup with timeline, weekly trend, snapshot comparison, tasks, recent edits, data coverage, calculator, and propose_action.
  - The dashboard and the copilot call the *same* analytics functions, so their numbers cannot disagree.
- **Reliable calculations:** a safe arithmetic tool (no `eval`) is mandated for every derived number.
- **Honest about gaps:** `get_data_coverage` lists what the data lacks, and the system prompt requires the copilot to say when the data cannot answer:
  - sponsor spend and ROI
  - cash receipts unless logged
  - reasons for losses
  - causal uplift
- **Ambiguity:** entity lookup returns "ambiguous" with candidates (for example, there are 10 "Aster" brands) or "not found", and the copilot asks a clarifying question.
- **Execution with confirmation:** `propose_action` only creates a *pending* action shown as a card. Nothing is written until the user presses **Confirm**. Confirmed tasks are tagged "proposed by the analyst" with the evidence attached, and analytics refresh immediately.
- **Follow-ups:** chat history is stored in Postgres per session, and the last 12 turns are sent with each request. The copilot re-queries tools rather than reusing stale numbers, so it handles data changed mid-conversation.
- **Snapshot-aware:** the copilot defaults to the date selected in the UI and states which snapshot each answer uses.

### Suggested demo workflow (insight to action)

1. Ask: *"Which campaigns should we scale, change or stop, and why?"* The copilot cites the per-campaign funnel and rules: Brand Discovery Email is STOP (91 brands touched, 7.7% meeting rate, 0 confirmed).
2. Follow up: *"Pause it and create a task for Kabir to build the trigger list instead."* Two confirmation cards appear (update campaign, create task).
3. Press **Confirm**. The campaign status changes in Campaigns, the task appears in Tasks, and the edit shows in the audit log.
4. Ask: *"How much cash have we collected?"* The copilot says no receipts exist in the source data and that confirmed value (₹22.4L) is not cash. Then log a payment in Pipeline and ask again. The answer updates.
5. Ask about something absent, such as *"What was our ROI on LinkedIn?"* The copilot explains that spend is not in the data.

---

## 8. Architecture

```
Next.js 16 (App Router, TypeScript)
├── app/              pages (Overview, Campaigns, Pipeline, Tasks, Data) + API routes
├── components/       shell, date bar, copilot panel, charts (Recharts)
├── lib/analytics.ts  single source of truth for every metric (pure functions over loaded rows)
├── lib/tools.ts      copilot tool declarations + executors + confirm/reject
├── lib/agent.ts      tool-calling loop for Groq (OpenAI-compatible) or Gemini; model client injectable for tests
├── lib/db.ts         Postgres via DATABASE_URL (Supabase) or embedded PGlite for local dev
├── lib/seed.ts       loads data/sponsor_source.json (converted from the xlsx), de-duplicates, seeds plan
├── db/schema.sql     schema; source tables mirror the dataset, APP columns are marked
├── strategy/         model.py (slide numbers), explore_dataset.py (independent Python check), deck PDF
└── tests/            analytics cross-check vs Python, copilot tool + agent-loop tests
```

The database is created and seeded automatically on first request.

---

## 9. Setup

### Local (no accounts needed)

```bash
npm install
npm run dev            # http://localhost:3000, uses embedded Postgres in ./.pglite
npm test               # 6 tests: analytics cross-check, tools, confirm-before-write, agent loops
```

Set `GROQ_API_KEY` in `.env.local` to enable the copilot ([free key](https://console.groq.com/keys)). `GEMINI_API_KEY` works too if you prefer Gemini.

### Deploy (Supabase + Vercel)

1. Import this repo in Vercel.
2. In the Vercel project, open **Storage → Connect database → Supabase** (free plan). This creates or links a Supabase project and adds `POSTGRES_URL` automatically.
   - Alternative: set `DATABASE_URL` to Supabase's **Transaction pooler** connection string (port 6543).
3. Add the environment variable `GROQ_API_KEY`. Optionally set `GROQ_MODEL` (default `openai/gpt-oss-120b`). Alternatively, set `GEMINI_API_KEY` to use Gemini.
4. Redeploy and open the site once. Tables are created and the dataset is seeded automatically.

---

## 10. Tools used

| Tool | Plan | Use |
|---|---|---|
| Next.js, React, Recharts, node-postgres, PGlite | open source | app, charts, database access |
| Supabase | free tier | hosted Postgres |
| Vercel | Hobby (free) | hosting |
| Groq API (`openai/gpt-oss-120b`) | free tier | copilot model (Gemini supported as an alternative) |
| Python + openpyxl | open source | dataset profiling, model, independent verification |
| Claude (Anthropic) | paid | coding assistant for building the app and checking calculations |

**Reused:** the libraries above. **Written for this submission:** schema, analytics, rules, tools, agent loop, UI, model, deck. **Verified:** every analytics figure against the independent Python computation, and every copilot tool through tests.

---

## 11. Testing

- `tests/analytics.test.ts` checks three snapshots (28 Feb, 31 Mar, 20 Apr 2025) against Python figures:
  - KPIs, qualification mix and per-campaign results
  - target-version leakage: February must still show the launch plan
  - the confirmed-then-withdrawn deal
- `tests/copilot.test.ts`:
  - every tool runs
  - ambiguous and unknown lookups are handled
  - calculator safety
  - a proposed action writes nothing until confirmed, and a rejected one writes nothing at all
  - scripted models drive the full tool-call → result → answer loop in both the Groq (OpenAI-style) and Gemini formats
- Manual API checks on every write path:
  - edits change "Latest" while the 20 Apr 2025 snapshot stays identical
  - invalid stages and inputs are rejected with clear errors

---

## 12. Known limitations

- **No sponsor spend in the source data.** Budgets and spend are app-entered (seeded only for the plan campaigns), so cost per partner and ROI exist only once someone enters spend.
- **Cash collected starts at ₹0.** The dataset has confirmed values but no receipts. Payments are logged in Pipeline.
- **"Latest" uses the real current time for edits.** Edits made today sit after the 2025 data window, so the weekly trend chart (which covers the 2025 window) does not show them, but every KPI under "Latest" does.
- **Stale-deal ages in "Latest" use 20 Apr 2025 as the reference time.**
- **Win probability is an estimate.** It is the same campaign's closed-deal win rate (or the pooled stage rate when fewer than 3 deals have closed), set to 0 for stale deals or once the event has started.
- **No authentication.** Anyone with the link can edit. Use Reset to restore the original data.
- **The copilot needs a Groq (or Gemini) key.** Its answers depend on the model following the grounding rules; tool results are deterministic, but the wording is not.
- **Groq free tier allows about 8K tokens per minute and 200K per day.** To fit, tool definitions and results are deliberately compact, chat history is capped at 6 turns, and a rate-limited request waits and retries. Back-to-back questions can still take 10 to 20 seconds. Switching `GROQ_MODEL` or using a paid key removes the wait.
- **Anchor-package numbers are the least evidenced part of the model**, which is why that bet carries confidence 0.4 and the explicit fallback on Slide 3.
