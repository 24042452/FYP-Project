# Insights v2: tabs, more charts, suggestions and downloads (design)

Date: 2026-11-29. Status: ready for Dylan's approval. Credited to Chow Sherwin (insights and dashboards): commits authored as `sherwinhp <218709316+sherwinhp@users.noreply.github.com>`, branch `feat/insights-v2`, PR opened from Dylan's login, merged with a merge commit.

## 1. Why

Insights today (`/insights`, PR #14, `docs/features/insights.md`) is one page with three findings and four small charts. Dylan finds it too simple. He wants the page to show **the whole business** for three moments:

1. **Daily use:** how much money came in today and how people paid.
2. **Comparing:** today, this week or this month against the one before.
3. **Month-end:** an owner comparing outlets and deciding what to change.

It must also **impress NETS at the Touchpoint demo**. Every chart has to say what it shows so a non-tech-savvy owner can read it, and the page should **give suggestions**. Each tab can be **downloaded**, and so can a **full report**.

## 2. Goals, non-goals, anti-goals

Goals
- Four tabs: **Overview** (daily use), **Sales patterns**, **Payments**, **Outlets** (month-end).
- Every chart: a plain title, a "How to read this" line, labelled bars or points, a legend when there is more than one series, a dollar or count scale, and exact values on hover or tap.
- Suggestions worked out from the data, with a link to act where the portal can help (Promotions, Offers, Sales & payments, Check-up).
- Downloads: per tab (PDF or Excel) and a full report (PDF or Excel), following what is on screen. The Reports page also offers an "Insights report" per full month.

Non-goals
- **Customer-level analysis** (repeat, new or returning customers). There is no customer id in the data; STAN is a payment reference. It is not faked.
- AI-written suggestions. Suggestions are fixed rules (works without an API key; the same at every demo).
- Changing Home. Home keeps its own headline and "This week in numbers".
- Real forecasting models. The one forecast is a simple, labelled estimate.

Anti-goals (a failure even if it works)
- A chart a merchant cannot read: no labels, unexplained colours, jargon.
- Figures that disagree with Home or Sales & payments for the same days and outlet. The same rules are used: gross = successful payments; counts exclude refunded payments.
- A slow page. Each tab loads only what it shows. Overview also loads one small set of summary figures for its suggestions (section 5.6).
- A suggestion that is wrong or alarming on normal data. Every rule has a threshold and stays quiet below it.

## 3. Constraints

- Next.js 15 App Router, plain JavaScript, Tailwind, Recharts (already used), MySQL via `lib/data/` with the merchant id from the session in every query, plus an isolation test per new data function.
- Design: Option 1 · Clean Console (`DESIGN.md`). Blue #0B4DB8 for data, grey for "before", red only for the main action and problems, Inter. **Chart labels at the standard size: axis ticks 12px, value labels 11px, fill `#46536A`** (as `components/insights/InsightBars.jsx`). Animations (count-ups, bars growing, fade-in) are off with reduced motion. Checked at 375px and desktop.
- Access stays as today: Insights follows the "Showing" outlet menu. An outlet manager sees only their outlet. Head office sees the chosen franchisee, read only. The Outlets tab needs 2+ outlets and "All outlets".
- Downloads reuse ExcelJS (`lib/export/xlsx.js`) and @react-pdf/renderer (`lib/export/pdf.jsx`); no new packages.
- Days are Singapore days; money is integer cents.

## 4. Approaches considered

- **A. One long page** with a Day/Week/Month switch driving everything. Simplest, but long on phones, and the daily figure gets lost.
- **B. Tabs (chosen by Dylan).** One job per tab, the same pattern as the Promotions and Offers tabs. It serves all three moments and gives NETS a clear story. Costs more building.
- **C. Report-style page** with a PDF. Good for month-end, weak for daily use. Kept only as the "Full report" download.

Overview layout: Dylan compared three (figures first, answer first, side by side) in the visual companion and picked **side by side** ("C"), with labelled charts at standard label size. The other tabs follow the same look; their layout is the builder's call within section 5.

## 5. The design

### 5.1 Page frame

- Title "Insights", sub-line "Analytics · the whole business" (or "at <outlet>"), and the date.
- Tabs as links: `?tab=overview` (default), `patterns`, `payments`, `outlets`. Each has its own URL and works without JavaScript. The **Outlets** tab is not shown when there is one outlet or one outlet is picked; `?tab=outlets` then falls back to Overview.
- On the tab row's right: **Download ▾** (PDF, Excel) for the current tab and **Full report ▾** (PDF, Excel), the full report in red as the main action. On phones they wrap under the tabs.
- Period controls:
  - Overview: **Day / Week / Month** (`?period=day|week|month`, default `day`) on the comparison panel.
  - The other three tabs: the existing range switch **Last 4 weeks / 3 months / 6 months** (`?range=4w|3m|6m`, default `3m`). These are whole weeks ending yesterday, kept from v1.
- No data in range: the existing "Not enough sales yet" panel.

### 5.2 Overview (daily use): layout C

Left panel, **Money in today**:
- Today's gross so far (counts up), and the change against the same weekday last week up to the same hour ("▲ 12% vs last Sunday ($2,220)").
- **How customers paid today:** one stacked bar plus a legend with share and dollars per payment type ("NETS QR 46% · $1,144"), biggest first.
- Number of sales today.

Right panel, **Compared with before** (Day / Week / Month):

| Period | This | Before | Bars (labels under each pair) |
|---|---|---|---|
| Day | today so far | same weekday last week, up to the same hour | by hour (8am, 9am…; hours not yet reached show only the grey bar) |
| Week | Monday to today | the same days last week | Mon…Sun |
| Month | 1st to today | the same day numbers last month (capped at that month's length) | weeks of the month (1–7, 8–14, 15–21, 22–28, 29–end) |

- Legend: blue "This week" / grey "Last week" (wording per period). The scale has dollar ticks. A tap or hover shows "Sat 28 Nov · $2,742 · last Sat $2,540 · ▲ 8%".
- Three tiles under the chart: **Sales**, **Average spend** (gross ÷ successful payments), **NETS fees**, each with % change. "No sales before" shows "New" instead of a %.

Under both, **Suggestions:** the top 3 from all tabs (section 5.6), each with a link to act.

Day compares with the **same weekday last week** (shops have a weekly rhythm; Sunday vs Saturday would mislead). Home's "Today in numbers" compares with yesterday. Both say what they compare with, so the two figures can differ without contradicting each other. *(Builder check: my call.)*

### 5.3 Sales patterns (range switch)

- **What we noticed:** v1's three findings cards (best days, rush hours, quiet time) stay at the top of this tab, so the demo script's Insights part still works with only small changes. *(Builder check: my call.)*

- **When you're busy (heat map):** weekday rows (Mon–Sun) × open hours; darker blue means more sales. Cells are labelled on hover or tap ("Fri 12–1 pm · $1,240 on average"). A legend runs from "Fewer sales" to "More sales". On phones it shows the open hours only and scrolls sideways inside its panel (the page never scrolls sideways).
- **Best days:** from v1, now with a dollar scale and labels.
- **Busiest hours:** from v1, with labels; rush hours darker. "Lunch rush" and similar names stay.
- **Sales by month, and this month's estimate:** from v1 (6 full months and this month so far, striped). New: a dashed "estimate" bar for this month, worked out as the month so far plus, for each remaining day, the average for that weekday over the last 4 full weeks. Labelled "Estimate, not a promise".
- **Average spend by weekday:** a new small bar chart. It answers whether customers spend more per visit on some days.

### 5.4 Payments (range switch)

- **How customers pay:** share and dollars per type (from v1).
- **Payment mix over time:** stacked bars per week, one colour per type, in shades of blue, with legend and labels. It shows a type growing or shrinking.
- **Average spend by payment type.**
- **Failed payments:** failure rate (failed ÷ attempts) per type, and the top 3 reasons in plain words from `lib/failure-codes.js` ("The customer's bank declined it") with what to do. It links to Sales & payments filtered to failed payments.
- **NETS fees:** fees per payment type and as % of that type's sales. Uses the fees stored on each payment (the synthetic rates from `lib/fees.js`). A note says so, and that real NETS rates are agreed with NETS.
- **Refunds:** count and amount in the range, and change against the previous range of the same length.

### 5.5 Outlets (2+ outlets, "All outlets"; range switch)

- **Outlet table:** outlet, sales, change vs the previous range of the same length, share of the business, number of sales, average spend, failed-payment rate. Sorted by sales, best first. Tags: "Top outlet" (highest sales); "Needs a look" (sales down 10%+ against the previous range, or failed rate above 5%). On phones it becomes one card per outlet.
- **Sales by week, per outlet:** a line chart with one line per outlet, a legend with outlet names, and labelled weeks.
- **Payment mix per outlet:** one stacked bar per outlet (same colours as Payments).
- **Busiest day per outlet:** one line of text per outlet ("Bedok Mall: Saturdays").

### 5.6 Suggestions (rules)

A pure module (`lib/insights/suggestions.js`) takes summary figures and returns suggestions `{id, tab, title, text, link?, weight}`. Each tab shows its own at the bottom, worked out over that tab's range. Every rule has a threshold and stays quiet below it.

Overview shows the top 3 by weight. Its rules are worked out over the **default range (last 3 months)**, so the same suggestion reads the same on Overview and on its own tab at the default range. To stay fast, Overview loads one compact summary for this: per-channel stats, the hour/weekday grid, failure reasons, per-outlet stats and refund totals, all over the 3 months. It does not load the full chart data of the other tabs. Rules that compare ("rising") compare the range with the previous range of the same length. *(Builder check: my call.)* Starting rules (wording per rule is the builder's, kept plain):

| Rule | Shows when | Says / links |
|---|---|---|
| Quiet time | the existing v1 quiet-time rule | try a deal in those hours → Promotions > Your own |
| Main payment type | one type ≥ 40% of sales | make it easy (e.g. keep the QR standee at the counter) → Offers |
| Fees rising | fees up ≥ 10% while sales rose less | which type caused it |
| Failed payments | failed rate ≥ 3% | top reason and its action → Sales & payments (failed) |
| Best day | best weekday ≥ 15% above average | plan staff and stock for it |
| Outlet needs a look | an outlet tagged "Needs a look" | name it and why → Outlets tab |
| Refunds rising | refunds up ≥ 25% and at least 5 refunds | check what is being refunded → Refunds & disputes |
| Month on track | estimate vs last full month, either way ≥ 5% | "on track for about $X, Y% more/less than October" |

### 5.7 Downloads

- One route: `GET /api/export/insights?scope=tab|full&tab=…&period=…|range=…&format=pdf|xlsx`. Merchant and outlet come from the session and the outlet cookie (same as the page), never from the address. Responses are `private, no-store`.
- **Tab PDF:** heading, business, outlet, period, the tiles, each chart drawn as labelled bars (react-pdf `Svg`), "How to read this" lines, and the suggestions. **Tab Excel:** one sheet per chart with the numbers behind it, plus a "About this file" sheet (business, outlet, period, generated at).
- **Full report PDF:** a cover (business, outlet, period), a one-page summary (key figures and the top suggestions), then one section per tab (Outlets only when it applies). **Full report Excel:** one sheet per chart across all tabs, grouped by tab.
- "Follow the screen" (Dylan's rule), made exact *(builder check: my call)*:
  - A **tab download** uses that tab's control: Overview its Day/Week/Month; the other tabs their range.
  - The **full report** carries both controls from the address. Its Overview section uses the chosen Day/Week/Month. The Sales patterns, Payments and Outlets sections use the chosen range (default 3 months) whichever tab it was pressed on, because a heat map or weekly mix of one day means nothing. The cover states both periods.
- File names: `insights-<tab>-<period>.pdf|xlsx` and `insights-report-<period>.pdf|xlsx`, where `<period>` is a date (`2026-11-29`), week (`week-2026-11-23`), month (`2026-11`) or range (`2026-08-31-to-2026-11-28`).
- **Reports page:** each full-month row gets "Insights report" with PDF and Excel. That is the full report for that calendar month: every section uses the month's dates (first to last day) instead of the rolling range. **All outlets**, because Reports is a whole-business page (`MERCHANT_WIDE_PATHS`, "Showing all outlets" note; outlet managers cannot open it). *(Builder check: my call.)*
  - For a finished month, the Overview section becomes **"The month at a glance"**: month total and change vs the month before, the comparison by week of the month, payment mix, sales count, average spend and fees. There is no "today", no "so far" and no estimate. The "Month on track" suggestion is left out.
  - So each tab model takes a **date span** (from, to) plus a mode: `live` (the page and its downloads) or `month` (a finished calendar month).

### 5.8 Data

New read-only functions, each filtered by the session merchant (and outlet when given), each with an isolation test:
- Hourly sales for given days (Day comparison). The existing `getHeatmap` by date range can serve this, or a small `getHourlySales`.
- Per-channel stats over a range: attempts, successful payments, gross, fees, failed.
- Failure reasons over a range: failure code and count.
- Per-outlet stats over a range: gross, successful payments, attempts, failed. Plus per-outlet weekly gross, per-outlet channel gross and per-outlet weekday gross.
- Refund totals over a range (via `listRefunds` or a small total query).

Pure models in `lib/insights/` (no database, no clock), one per tab, building on `buildInsightsModel` where it already does the work, plus `suggestions.js`. The page and the export route both use the same models, so the screen and the files always match.

### 5.9 Tests

- Unit: each tab model (comparison maths including month-length caps and "so far" hours, estimate, heat map, outlet tags, empty data), every suggestion rule (shows above and stays quiet below its threshold), the export builders (sheets and names).
- Integration: an isolation test per new data function; the export route refuses another merchant's outlet.
- End-to-end: each tab opens and shows its charts with labels; the period and range switches; Outlets hidden for one outlet and for an outlet manager; downloads give a `.pdf` and an `.xlsx` with the right names; the Reports link; no sideways scroll at 375px.
- `docs/features/insights.md` rewritten; test plan rows added.

## 6. Delivery

No deadline yet (Dylan, 29 Nov). **One PR.** Build in this order, which is also the order to drop from the end if time runs short:
1. Page frame and tabs, Overview, and the suggestions
2. Sales patterns
3. Outlets
4. Payments
5. Per-tab downloads (PDF and Excel)
6. Full report, and the "Insights report" link on the Reports page

## 7. Left to the builder

- Exact suggestion wording within the rules above, and tie-breaks between suggestions of equal weight.
- Chart component structure (extend `InsightBars` or add components); colour shades for multiple series within the blue family plus grey.
- Whether Day comparison uses `getHeatmap` or a new hourly query.
- PDF page layout details.
