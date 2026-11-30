# Insights week heat map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Sales patterns heat map into a real, live week with a week picker, a "compare with the week before" mode and a legend with dollar ranges.

**Architecture:** A pure model `lib/insights/week-heat.js` builds one or two week grids (with "not yet" cells, a shared scale and a legend) from `getHeatmap` rows for Monday–Sunday. The loader adds it to the Sales patterns model from `week`/`compare` in the address; `HeatGrid` renders it; the downloads read the same model.

**Tech Stack:** Next.js 15 (plain JS), Tailwind, MySQL via `lib/data/sales.js#getHeatmap`, Vitest, Playwright (Edge).

**Spec:** `docs/superpowers/specs/2026-11-30-insights-week-heatmap-design.md`

## Global Constraints

- Branch `feat/insights-week-heatmap`; every commit authored and committed as `sherwinhp <218709316+sherwinhp@users.noreply.github.com>`; no Claude lines anywhere; Dylan merges with a merge commit.
- Only the heat map changes; best days, busiest hours and sales by month stay range averages. No database change.
- Money in integer cents; Singapore dates; the merchant and outlet come only from the session and the outlet menu.
- Chart text 12px ticks / 11px values; animations off with reduced motion; no sideways page scroll at 375px; keyboard: one tab stop, arrow keys.
- Copy: "Sales by hour · This week (so far), 30 Nov – 6 Dec"; legend "No sales · $1–$40 · … · $160+ an hour" plus "Not yet"; tip "Mon 30 Nov, 12–1 pm: $186".

## Review Focus

1. A `week` in the address that is not a Monday, is in the future, or is more than 26 weeks back: falls back to this week (Task 1 test).
2. A week with no sales at all: grid of "No sales", legend still readable, no NaN thresholds (Task 1 test).
3. Just after midnight on a Monday: this week shows every square "Not yet" (Task 1 test).
4. Compare totals are like for like (the week before only up to the same day and hour), never a part-week against a whole week (Task 1 test).
5. Outlet manager or a chosen outlet: the heat map follows that outlet (Task 2 loader test).

---

### Task 1: Week heat model

**Files:** Create `lib/insights/week-heat.js`; Test `tests/unit/insights-week-heat.test.js`

**Interfaces — Produces:**
- `parseWeek(v: unknown, today: string) → string` — the Monday of this week unless `v` is a Monday between 25 weeks back and this week.
- `weekOptions(today: string) → {monday: string, label: string}[]` — 26 weeks, newest first, labels `This week`, `Last week`, then `Week of 16 Nov`.
- `buildWeekHeat({hours: number[], weeks: {monday: string, heat: {dow, hour, grossCents}[]}[], nowIso: string, mode?: 'live' | 'month', monthLabel?: string}) → {grids: {monday, title, label, cells: {dow, hour, cents, level, notYet, tip}[]}[], legend: {level: number, label: string}[], compare: {thisCents, beforeCents, change, text} | null, hours: number[]}`
  - `hours`: the given open hours plus any hour with sales in the shown weeks, sorted.
  - `notYet`: the cell's date is after today, or it is today and its hour is after the current Singapore hour (live, the current week only).
  - Levels 0 (no sales) and 1–4 from the 25/50/75th percentiles of the non-zero cents across all shown grids, each rounded up to a friendly amount ($5 under $100, $10 under $500, else $50). Legend labels: `No sales`, `$1–$40`, `$40–$90`, `$90–$160`, `$160+`.
  - `compare` (two weeks): this week's total so far vs the week before up to the same weekday and hour (the current hour counted by minutes, as on Overview); text `$4,210 so far vs $3,980 at the same point last week (▲ 5.8%)`; for a past week, whole weeks.
  - Titles: `This week (so far), 30 Nov – 6 Dec`, `Last week, 23 – 29 Nov`, `Week of 16 Nov, 16 – 22 Nov`; month mode one grid titled `Average week in October` (cells are averages passed in, no `notYet`).

- [ ] Step 1: Write failing tests: `parseWeek('2026-11-24', '2026-11-30')` (a Tuesday) → `'2026-11-30'`; `parseWeek('2026-11-23', '2026-11-30')` → `'2026-11-23'`; a Monday 30 weeks back → this week. At `nowIso` Monday 30 Nov 09:30 SGT, this week's Tuesday–Sunday cells and Monday 10:00+ are `notYet`, Monday 9:00 is not; at Monday 00:30 every cell is `notYet`. Thresholds from cents `[1000, 3000, 6000, 12000, 20000]` give a 4-step legend with friendly bounds and the top cell level 4. All-zero week → every level 0, legend `['No sales', ...]` without `NaN`. Compare: this week Mon 9am $10 so far vs week before Mon 8am $5 + 9am $10 at 09:30 → before = $10, `change.text` `▲ 0%`/`No change` as per `pctChange`. `weekOptions` length 26, first two labels `This week`, `Last week`.
- [ ] Step 2: Run `npx vitest run --project unit tests/unit/insights-week-heat.test.js` → FAIL (module missing).
- [ ] Step 3: Implement.
- [ ] Step 4: Run again → PASS.
- [ ] Step 5: Commit `feat(insights): week heat model (live week, shared scale, dollar legend)`.

### Task 2: Loader, page and heat map UI

**Files:** Modify `lib/insights/load.js`, `app/(portal)/insights/page.jsx`, `components/insights/HeatGrid.jsx`, `components/insights/PatternsTab.jsx`, `lib/insights/links.js`; Test `tests/integration/insights-load.test.js`, `tests/unit/insights-links.test.js`, `tests/e2e/insights.spec.js`

**Interfaces — Consumes:** Task 1. **Produces:** `loadInsights({..., week?: string, compare?: boolean})` adds `out.patterns.weekHeat` (Task 1 model); live: `weeks` = the chosen Monday (and the Monday before when `compare`), each loaded with `getHeatmap(merchantId, monday, monday + 6, outlet)`; month mode: one grid of the month's averages. `insightsHref({tab, period, range, week?, compare?})` keeps `week` and `compare` on Sales patterns only.

- [ ] Step 1: Failing tests: loader with `week` = last Monday returns `weekHeat.grids[0].title` starting `Last week`; with `compare: true` two grids; outlet given → only that outlet's sales. Links: `insightsHref({tab:'patterns', period:'day', range:'3m', week:'2026-11-23', compare:true})` → `/insights?tab=patterns&week=2026-11-23&compare=1`. E2E TC-INS-11: Sales patterns shows `Sales by hour · This week (so far)`; the legend shows `No sales`, a `$` range and `Not yet`; choosing Last week changes the title; "Compare with the week before" shows two grids on desktop and a This week / Week before switch on phones; TC-MOB-01 still passes.
- [ ] Step 2: Run them → FAIL.
- [ ] Step 3: Implement the loader, the week picker (a segmented This week | Last week plus a select of `weekOptions`, as links/a GET form), the compare toggle, the grids (side by side on `lg`, switch below), the legend with swatches and labels, "Not yet" as a light diagonal pattern, keyboard arrows kept.
- [ ] Step 4: Run unit, integration, e2e → PASS. Check desktop and 375px screenshots.
- [ ] Step 5: Commit `feat(insights): Sales by hour by week, with compare and a dollar legend`.

### Task 3: Downloads, month report and docs

**Files:** Modify `lib/export/insights-content.js`, `app/api/export/[kind]/route.js` (pass `week`, `compare`), `components/insights/InsightTabs.jsx`/page download queries, `docs/features/insights.md`, `docs/04-documentation-and-test-plan.md`; Test `tests/unit/insights-export.test.js`

- [ ] Step 1: Failing tests: the Patterns heat sheet is named `When you are busy` and its rows are the chosen week's real cents with a "Not yet" text for not-yet cells; with compare, a second sheet `Week before`; PDF still renders.
- [ ] Step 2: Run → FAIL. Step 3: Implement (downloads pass `week` and `compare` from the screen). Step 4: Run all suites (`npm run lint`, `npm test`, `npm run test:integration`, `npm run seed`, `npm run test:e2e`) → PASS. Update docs and test results.
- [ ] Step 5: Commit `feat(insights): week heat map in downloads and month report; docs`. Push, open the PR from Dylan's login (no Claude lines), send the preview link and screenshots.
