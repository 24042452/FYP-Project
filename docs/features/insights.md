# Insights (Analytics)

## What it is for
The whole business on one page, in four tabs, for three moments:
- **Daily use:** how much money came in today and how customers paid.
- **Comparing:** today, this week or this month against the one before.
- **Month-end:** an owner comparing outlets and deciding what to change.

Every chart has a plain title, a "How to read this" line, labels under its bars or points, a legend when there is more than one colour, a dollar scale, and exact figures on hover or tap. Each tab ends with suggestions worked out from the sales. Every tab downloads as PDF or Excel, and so does a full report. Insights v1 (findings and four charts, PR #14) was built by Chow Sherwin. v2 (tabs, more charts, suggestions, downloads) was designed 29 Nov 2026 (`docs/superpowers/specs/2026-11-29-insights-v2-design.md`), with Overview layout C (side by side) picked by Dylan.

## Where it lives
- Page: `/insights` (`app/(portal)/insights/page.jsx`). The address carries `?tab=overview|patterns|payments|outlets` (default Overview), `period=day|week|month` (Overview, default day) and `range=4w|3m|6m` (the other tabs, default 3m). Links: `lib/insights/links.js`.
- Loader: `lib/insights/load.js` (`loadInsights`) loads only what a tab needs and builds its model. The page and the downloads both use it, so the screen and the files always match.
- Models (pure, no database or clock): `periods.js` (Day/Week/Month windows, `pctChange`), `overview.js`, `model.js` (v1: findings, trend, best days, busy hours; now also takes a span), `patterns.js` (heat map, month estimate, average spend by weekday), `payments.js`, `outlets.js`, `suggestions.js` (rules, `tagOutlet`).
- Data: `lib/data/insights.js` (`getHourlyStats`, `getChannelStats`, `getFailureReasons`, `getRefundTotals`, `getOutletStats`, `getOutletWeekly`, `getOutletChannels`, `getOutletWeekdays`), plus `getDailySales` (now with `feeCents`), `getHeatmap` and `getOutletSales` in `lib/data/sales.js`. Every query filters by the session merchant (and outlet when one is chosen).
- Components: `components/insights/` (`InsightTabs`, `RangeNav`, `OverviewTab`, `PatternsTab`, `PaymentsTab`, `OutletsTab`, `CompareBars`, `InsightBars`, `HeatGrid`, `MixOverTime`, `OutletLines`, `PayMix`, `Suggestions`, `DownloadMenu`).
- Downloads: `GET /api/export/insights` (`app/api/export/[kind]/route.js`), built by `lib/export/insights-content.js` (what goes in the files), `insights-xlsx.js` and `insights-pdf.jsx`.

## The tabs
- **Overview** (side by side):
  - **Money in today:** today so far against the same weekday last week up to the same hour, the number of sales, and how customers paid (share and dollars per payment type).
  - **Compared with before:** Day / Week / Month switch.
    - Day: today by hour vs the same weekday last week (hours still to come show only last week's bar). The current hour last week counts only the minutes so far, so 9:30 am compares with half of last week's 9 am.
    - Week: Monday to today vs the same days last week, Mon…Sun.
    - Month: the 1st to today vs the same day numbers last month, capped at that month's last day, by week of the month (1–7, 8–14, …).
    - Tiles under the chart: Sales, Average spend, NETS fees, each with its change.
  - The top 3 suggestions, worked out over the last 3 months.
- **Sales patterns:** v1's "What we noticed" cards; **Sales by hour** (a real week, Sherwin's feedback 30 Nov, design `docs/superpowers/specs/2026-11-30-insights-week-heatmap-design.md`):
  - Week picker: **This week** (default, live), **Last week**, or any of the last 26 weeks (`week=YYYY-MM-DD`, a Monday; anything else means this week). Title like "This week (so far), 30 Nov – 6 Dec".
  - Each square is that hour's real sales in that week. In this week, later days and today's later hours are **Not yet** (white with thin grey lines); on a Monday morning only Monday's hours so far are filled in.
  - **Compare with the week before** (`compare=1`): two grids side by side on wide screens, a This week / Week before switch on phones, one shared colour scale, and a line like "$4,210 so far vs $3,980 at the same point last week (▲ 5.8%)" (like for like: the week before up to the same day, hour and minute; past weeks whole).
  - Legend "Sales in an hour": No sales (white, outlined) and four blues with dollar ranges from the weeks shown ("Up to $150 · $150–$360 · $360–$550 · $550+"; quartiles rounded to $5/$10/$50, or even steps up to the busiest hour when only a few hours had sales, so the busiest is always darkest). "Not yet" (in the legend and the how-to line) only when some square has not happened yet, so never for a past week. A week with no sales yet shows only No sales and Not yet.
  - The phone switch starts again on the chosen week after any change; the two-grid layout is CSS only (no flash on desktop). A made-up date in `week=` (like 2027-02-29) means this week. The Excel sheet is "Sales by hour" (and "Week before" when comparing); a month report's note says the cells are averages.
  - Tap or focus a square for "Mon 30 Nov, 12–1 pm: $186"; one keyboard stop, arrow keys move; scrolls inside its panel on phones. The monthly report shows "Average week in October" instead (`lib/insights/week-heat.js`, `components/insights/WeekHeat.jsx`).
  - Then **Sales by month** (the last 12 full months and this month so far) with a dashed **estimate** bar for this month (month so far + each remaining day at the average for its weekday over the last 4 full weeks, "not a promise"); **Average spend** per weekday; **Best days**; **Busiest hours**.
- **Payments:** how customers pay; payment types week by week (whole weeks, stacked); average spend by type; **failed payments** (rate per type, the top 3 reasons in plain words with what to do, link to Sales & payments filtered to failed); **NETS fees** per type and as % of that type's sales (synthetic prototype rates, said on the page); **refunds** with change.
- **Outlets** (2+ outlets and "All outlets" only; otherwise the tab is hidden and `?tab=outlets` shows Overview): a comparison table (a card per outlet on phones) with sales, share, change, sales count, average spend and failed rate, tagged **Top outlet** and **Needs a look** (sales down 10% or more, or more than 5% failed); sales by week, one line per outlet (whole weeks only); how customers pay at each outlet.

Each payment type has one fixed colour in every chart. "This" is blue, "before" is grey. Axis labels are 12px and value labels 11px (on phones only the highlighted bars keep their value label). Count-ups, growing bars and fade-ins are off with reduced motion.

## Suggestions
Fixed rules (`lib/insights/suggestions.js`), each quiet below its threshold, most important first: failed payments ≥ 3% (with the top reason's action), an outlet that needs a look, refunds up ≥ 25% by amount (or starting from none) with at least 5, fees up ≥ 10% while sales rose less (says which payment type most of the rise came from), a quiet stretch (v1 rule, links to Promotions > Your own), this month on track ≥ 5% above or below last month, one payment type ≥ 40% of sales (links to Offers), a best day ≥ 15% above the others. Overview shows the top 3 (worked out over 3 months, also in the full report whatever range is chosen); each other tab shows its own (over its range).

## Downloads
- **Download ▾** (each tab): PDF or Excel, following what is on screen. The file name says what it covers, e.g. `insights-overview-week-2026-11-23.xlsx` or `insights-patterns-2026-08-30-to-2026-11-28.pdf`.
- **Full report ▾**: PDF with a cover, a summary (Sales, Average spend, NETS fees and the top suggestions) and a section per tab; Excel with "About this file" and every tab's sheets. The Overview section follows Day/Week/Month; the other sections follow the range. Named `insights-report-<period>`.
- **Excel:** one sheet per chart with the numbers behind it (money as dollars). **PDF:** each chart as labelled horizontal bars (paired for comparisons, a shaded grid for the heat map) with its figures. ▲/▼ print as +/− because the PDF font cannot draw arrows.
- **Reports page:** each finished month has **Insights report (PDF)** and **(Excel)** (`?scope=full&month=YYYY-MM`): the whole business, the calendar month, Overview as "The month at a glance", no estimate.
- Rules: the business and outlet come from the session and the outlet menu, never from the address. Head office with no franchisee chosen is sent to the group overview. Outlets for an outlet manager or one outlet gives 400. The month report needs a whole-business login (403 otherwise) and a finished month from December 2025 (400 otherwise). Responses are `private, no-store`.

## Who sees what
Follows the outlet menu. An outlet manager sees only their outlet and no Outlets tab. Head office sees the chosen franchisee (read only; nothing to change on this page).

## Known limits
- No customer-level figures (repeat or new customers): there is no customer id in the data.
- Fees use the prototype's synthetic rates (`lib/fees.js`), not NETS's real rates.
- Suggestions are fixed rules, not AI.

## Tests
- Unit: `insights-periods`, `insights-overview`, `insights-model`, `insights-patterns`, `insights-payments`, `insights-outlets`, `insights-suggestions`, `insights-links`, `insights-export` (`tests/unit/`)
- Integration: `tests/integration/insights-data.test.js` (every new query, with merchant and outlet isolation), `tests/integration/insights-load.test.js` (what each tab loads, Outlets rules, month mode)
- End-to-end: `tests/e2e/insights.spec.js` TC-INS-01…08b
