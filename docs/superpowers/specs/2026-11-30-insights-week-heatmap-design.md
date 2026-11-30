# Insights: "Sales by hour" heat map by week (design)

Date: 2026-11-30. Status: approved by Dylan (feedback from Chow Sherwin). Commits authored as `sherwinhp`, branch `feat/insights-week-heatmap`, merged with a merge commit.

## Why
The Sales patterns heat map shows averages over the chosen range, so it looks like "a week" without saying which one. Owners want a real week, live today, a way to compare with the week before, and a legend that says what each colour means. Closer to industry dashboards (hourly sales by date with a numeric legend).

## Approaches
- A. Two grids side by side for comparing (picked for desktop): easy to read, same scale.
- B. One grid with a This week / Week before switch (picked for phones): compact.
- C. One grid of differences (green up, red down): strong for change but unfamiliar. Not chosen.

## Design
- Only the heat map changes. Best days, busiest hours and sales by month stay range averages.
- Title "Sales by hour · This week (so far), 30 Nov – 6 Dec" (or "Last week", or "Week of 16 Nov").
- Week picker above the grid: This week (default) | Last week | Pick a week (any of the last 26 weeks, "Week of 23 Nov"). Address `week=YYYY-MM-DD` (a Monday; anything else falls back to this week).
- Live: in this week, days after today and today's hours after the current hour are "Not yet" squares (no colour, a plain pattern).
- Each square is that hour's actual sales in that week. Columns are the open hours of the range (as before), widened to any hour that has sales in the shown weeks, so weeks line up.
- Compare toggle "Compare with the week before" (`compare=1`): desktop shows two grids side by side with one shared scale; phones show one grid with a This week / Week before switch. A line gives each week's total and the change, like for like: this week so far against the week before up to the same day and hour.
- Legend: five shades with dollar ranges per hour, from the weeks shown ("No sales · $1–$40 · $40–$90 · $90–$160 · $160+ an hour"), plus a "Not yet" swatch and a how-to-read line. Tapping a square shows "Mon 30 Nov, 12–1 pm: $186". Arrow keys still move between squares.
- Monthly report (Reports page): keeps the whole-month average, titled "Average week in October", with the same dollar legend.
- Downloads: the Sales patterns PDF and Excel follow the chosen week and compare setting.
- No database change: `getHeatmap(merchantId, monday, sunday, outletId)` already gives one week.

## Tests
Model: not-yet days and hours, shared scale and legend ranges, week parsing, like-for-like totals. Loader: chosen week. E2E: default week, picker, compare (two grids on desktop, switch on phones), legend text, no sideways scroll at 375px.

## Left to the builder
Exact shade thresholds (quantiles rounded to friendly dollar amounts), the "Not yet" pattern, picker control styling within the Clean Console look.
