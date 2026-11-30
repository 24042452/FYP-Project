// Feature: Reports & downloads | what goes into the Insights PDF and Excel files
// Insights downloads: what goes in the files, built from the same loaded models as the page. Pure. The Excel
// builder writes each chart as a sheet; the PDF builder draws each chart and lists its figures.
import { addDays, dayOfWeek } from '../dates.js'
import { formatSGD } from '../money.js'
import { RANGES, insightDates } from '../insights/model.js'
import { monthName, shortDay } from '../recon/reconcile.js'

/**
 * @typedef {{header: string, money?: boolean}} Column
 * @typedef {{kind: 'bars', items: {label: string, value: number, text: string}[]}
 *   | {kind: 'pairs', labels: {this: string, before: string}, items: {label: string, a: number, b: number}[]}
 *   | {kind: 'heat', hours: string[], rows: {label: string, levels: number[]}[]}} Viz
 * @typedef {{sheet: string, title: string, how?: string, columns: Column[], rows: (string | number | null)[][], viz?: Viz}} Chart
 * @typedef {{tab: string, title: string, charts: Chart[]}} Section
 */

// Section: Tab names
export const TAB_TITLES = { overview: 'Overview', patterns: 'Sales patterns', payments: 'Payments', outlets: 'Outlets' }
/** Short tab names for full-report sheet names (Excel allows 31 characters). */
export const TAB_SHORT = { overview: 'Overview', patterns: 'Patterns', payments: 'Payments', outlets: 'Outlets' }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const tick = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`
/** @param {string} t */
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1)

// Section: File name and period heading | e.g. insights-report-2026-11
/**
 * File name without extension, from what is on screen.
 * @param {{scope: 'tab' | 'full', tab: string, period: string, range: string, today: string, month?: string | null}} p
 */
export function insightsFileName({ scope, tab, period, range, today, month = null }) {
  const lead = scope === 'full' ? 'insights-report' : `insights-${tab}`
  if (month) return `${lead}-${month}`
  if (scope === 'full' || tab === 'overview') {
    if (period === 'week') return `${lead}-week-${addDays(today, -dayOfWeek(today))}`
    if (period === 'month') return `${lead}-${today.slice(0, 7)}`
    return `${lead}-${today}`
  }
  const { from, to } = insightDates(/** @type {any} */ (range), today)
  return `${lead}-${from}-to-${to}`
}

/**
 * The period a file covers, in words, for its heading.
 * @param {{scope: 'tab' | 'full', tab: string, period: string, range: string, today: string, month?: string | null}} p
 */
export function periodText({ scope, tab, period, range, today, month = null }) {
  if (month) return `${monthName(`${month}-01`)} ${month.slice(0, 4)}`
  const year = today.slice(0, 4)
  const overview =
    period === 'week'
      ? `This week, ${shortDay(addDays(today, -dayOfWeek(today)))} to ${shortDay(today)} ${year}`
      : period === 'month'
        ? `${monthName(today)} ${year} so far`
        : `Today, ${shortDay(today)} ${year}`
  const { from, to } = insightDates(/** @type {any} */ (range), today)
  const ranged = `${RANGES[/** @type {keyof typeof RANGES} */ (range)].label}, ${shortDay(from)} to ${shortDay(to)} ${to.slice(0, 4)}`
  if (scope === 'full') return `${overview} · ${ranged}`
  return tab === 'overview' ? overview : ranged
}

// Section: Suggestions sheet
/** @param {any[]} list @param {string} tab */
function suggestionsChart(list, tab) {
  const mine = tab === 'overview' ? list.slice(0, 3) : list.filter((s) => s.tab === tab)
  return {
    sheet: 'Suggestions',
    title: 'Suggestions',
    columns: [{ header: 'What we noticed' }, { header: 'What you can do' }],
    rows: mine.length ? mine.map((s) => [s.title, s.text]) : [['Nothing needs your attention right now.', '']],
  }
}

// Section: Overview charts | Money in today, Compared with before
/** @param {any} m overview model @returns {Chart[]} */
function overviewCharts(m) {
  const { compare, intake } = m
  /** @type {Chart[]} */
  const charts = []
  if (intake) {
    charts.push({
      sheet: 'Money in today',
      title: 'Money in today',
      how: `All payments so far today, before NETS fees: ${formatSGD(intake.grossCents)} from ${intake.count} sales (${intake.change.text} vs ${intake.beforeLabel.replace(/^Last /, 'last ')} at this time).`,
      columns: [{ header: 'Payment type' }, { header: 'Share of sales (%)' }, { header: 'Amount', money: true }],
      rows: intake.mix.map((x) => [x.label, x.pct, x.cents]),
      viz: { kind: 'bars', items: intake.mix.map((x) => ({ label: x.label, value: x.cents, text: `${x.pct}% · ${formatSGD(x.cents)}` })) },
    })
  }
  const tiles = [
    ['Sales', compare.tiles.sales],
    ['Average spend', compare.tiles.avgSpend],
    ['NETS fees', compare.tiles.fees],
  ]
  charts.push({
    sheet: intake ? 'Compared with before' : 'Month at a glance',
    title: intake ? `${compare.labels.this} compared with ${compare.labels.before.replace(/^Last /, 'last ')}` : m.title,
    how: `${capital(m.how.replace(/^How to read this: /, ''))} ${tiles.map(([l, t]) => `${l}: ${formatSGD(t.cents)} (${t.change.text}).`).join(' ')}`,
    columns: [{ header: '' }, { header: compare.labels.this, money: true }, { header: compare.labels.before, money: true }],
    rows: compare.bars.map((b) => [b.label, b.future ? null : b.thisCents, b.beforeCents]),
    viz: { kind: 'pairs', labels: compare.labels, items: compare.bars.map((b) => ({ label: b.label, a: b.future ? 0 : b.thisCents, b: b.beforeCents })) },
  })
  return charts
}

// Section: Sales by hour charts | the week shown and the week before
/**
 * "Sales by hour": the week shown on screen (and the week before when comparing), one chart each. Cells are that
 * hour's sales; hours that have not happened yet say "Not yet". The legend's dollar ranges go in the note.
 * @param {any} wh the week heat model (lib/insights/week-heat.js)
 * @returns {Chart[]}
 */
function weekHeatCharts(wh) {
  // "Not yet" only when some square has not happened yet; a month report shows averages, so it says so.
  const legend = [...wh.legend.map((l) => l.label), ...(wh.anyNotYet ? ['Not yet'] : [])].join(' · ')
  const what = wh.mode === 'month' ? 'Each cell is the average sales in that hour on that weekday.' : 'Each cell is the sales in that hour.'
  return wh.grids.map((g, i) => ({
    sheet: i === 0 ? 'Sales by hour' : 'Week before',
    title: `Sales by hour · ${g.title}`,
    how: `${i === 0 && wh.compare ? `${wh.compare.text}. ` : ''}${what} Shades (sales in an hour): ${legend}.`,
    columns: [{ header: 'Day' }, ...wh.hours.map((h) => ({ header: tick(h), money: true }))],
    rows: DAYS.map((_, dow) => {
      const cells = wh.hours.map((h) => g.cells.find((c) => c.dow === dow && c.hour === h))
      const label = cells[0]?.tip.split(',')[0] ?? DAYS[dow]
      return [label, ...cells.map((c) => (c?.notYet ? 'Not yet' : (c?.cents ?? 0)))]
    }),
    viz: {
      kind: /** @type {const} */ ('heat'),
      hours: wh.hours.map(tick),
      rows: DAYS.map((d, dow) => ({ label: d, levels: wh.hours.map((h) => { const c = g.cells.find((x) => x.dow === dow && x.hour === h); return c?.notYet ? -1 : (c?.level ?? 0) }) })),
    },
  }))
}

// Section: Sales patterns charts | What we noticed, Sales by month, Average spend, Best days, Busiest hours
/** @param {any} m patterns model @returns {Chart[]} */
function patternsCharts(m) {
  const money = (bars) => bars.map((b) => [b.label, b.grossCents])
  const barViz = (bars) => ({ kind: /** @type {const} */ ('bars'), items: bars.map((b) => ({ label: b.label, value: b.grossCents, text: formatSGD(b.grossCents) })) })
  const months = [...m.trend.bars.map((b) => [b.partial ? `${b.label} (so far)` : b.label, b.grossCents])]
  if (m.estimate) months.push([`${months.at(-1)?.[0]?.toString().replace(' (so far)', '')} estimate`, m.estimate.cents])
  return [
    { sheet: 'What we noticed', title: 'What we noticed', columns: [{ header: 'Finding' }, { header: 'Detail' }], rows: m.findings.map((f) => [f.title, f.text]) },
    ...weekHeatCharts(m.weekHeat),
    {
      sheet: 'Sales by month', title: 'Sales by month', how: m.trend.say,
      columns: [{ header: 'Month' }, { header: 'Sales', money: true }], rows: months,
      viz: { kind: 'bars', items: months.map(([l, c]) => ({ label: String(l), value: Number(c), text: formatSGD(Number(c)) })) },
    },
    { sheet: 'Average spend', title: 'Average spend per sale, by weekday', how: m.avgSpend.say, columns: [{ header: 'Weekday' }, { header: 'Average spend', money: true }], rows: money(m.avgSpend.bars), viz: barViz(m.avgSpend.bars) },
    { sheet: 'Best days', title: 'Best days (average sales per weekday)', how: m.days.say, columns: [{ header: 'Weekday' }, { header: 'Average sales', money: true }], rows: money(m.days.bars), viz: barViz(m.days.bars) },
    { sheet: 'Busiest hours', title: 'Busiest hours (sales by hour)', how: m.hours.say, columns: [{ header: 'Hour' }, { header: 'Sales', money: true }], rows: money(m.hours.bars), viz: barViz(m.hours.bars) },
  ]
}

// Section: Payments charts | How customers pay, Failed payments, NETS fees, Refunds
/** @param {any} m payments model @returns {Chart[]} */
function paymentsCharts(m) {
  return [
    {
      sheet: 'How customers pay', title: 'How customers pay', how: m.say,
      columns: [{ header: 'Payment type' }, { header: 'Share of sales (%)' }, { header: 'Amount', money: true }],
      rows: m.mix.map((x) => [x.label, x.pct, x.cents]),
      viz: { kind: 'bars', items: m.mix.map((x) => ({ label: x.label, value: x.cents, text: `${x.pct}% · ${formatSGD(x.cents)}` })) },
    },
    {
      sheet: 'Types by week', title: 'How customers pay, week by week', how: 'Each week (Monday to Sunday), split by payment type.',
      columns: [{ header: 'Week of' }, ...m.overTime.series.map((s) => ({ header: s.label, money: true }))],
      rows: m.overTime.weeks.map((w, i) => [shortDay(w), ...m.overTime.series.map((s) => s.cents[i])]),
    },
    {
      sheet: 'Spend by type', title: 'Average spend by payment type',
      columns: [{ header: 'Payment type' }, { header: 'Average spend', money: true }], rows: m.avgSpend.map((a) => [a.label, a.cents]),
      viz: { kind: 'bars', items: m.avgSpend.map((a) => ({ label: a.label, value: a.cents, text: formatSGD(a.cents) })) },
    },
    {
      sheet: 'Failed payments', title: 'Failed payments', how: `${Math.round(m.failed.rate * 1000) / 10}% of payments failed (${m.failed.count} in this period).`,
      columns: [{ header: 'Payment type' }, { header: 'Failed (%)' }], rows: m.failed.byChannel.map((c) => [c.label, c.rate]),
      viz: { kind: 'bars', items: m.failed.byChannel.map((c) => ({ label: c.label, value: c.rate, text: `${c.rate}%` })) },
    },
    {
      sheet: 'Why payments failed', title: 'Most common reasons payments failed',
      columns: [{ header: 'Reason' }, { header: 'How many' }, { header: 'What to do' }], rows: m.failed.reasons.map((r) => [r.plain, r.count, r.action]),
    },
    {
      sheet: 'NETS fees', title: 'NETS fees by payment type', how: 'Sample rates in this prototype; real NETS rates are agreed with NETS.',
      columns: [{ header: 'Payment type' }, { header: 'Fees', money: true }, { header: 'Share of that type’s sales (%)' }], rows: m.fees.map((f) => [f.label, f.cents, f.pctOfSales]),
      viz: { kind: 'bars', items: m.fees.map((f) => ({ label: f.label, value: f.cents, text: `${formatSGD(f.cents)} · ${f.pctOfSales}%` })) },
    },
    {
      sheet: 'Refunds', title: 'Refunds',
      columns: [{ header: 'Refunds' }, { header: 'Amount', money: true }, { header: 'Change on the period before' }], rows: [[m.refunds.count, m.refunds.cents, m.refunds.change.text]],
    },
  ]
}

// Section: Outlets charts | comparison, Sales by week, payment mix
/** @param {any} m outlets model @returns {Chart[]} */
function outletsCharts(m) {
  return [
    {
      sheet: 'Comparison', title: 'How each outlet is doing', how: m.say,
      columns: [{ header: 'Outlet' }, { header: 'Sales', money: true }, { header: 'Share of sales (%)' }, { header: 'Change' }, { header: 'Sales count' }, { header: 'Average spend', money: true }, { header: 'Failed (%)' }, { header: 'Note' }],
      rows: m.rows.map((o) => [o.name, o.grossCents, o.sharePct, o.change.text, o.successes, o.avgSpendCents, o.failedRate, o.why ?? (o.tags.includes('top') ? 'Top outlet' : '')]),
      viz: { kind: 'bars', items: m.rows.map((o) => ({ label: o.name, value: o.grossCents, text: `${formatSGD(o.grossCents)} · ${o.sharePct}%` })) },
    },
    {
      sheet: 'Sales by week', title: 'Sales by week, per outlet',
      columns: [{ header: 'Week of' }, ...m.lines.series.map((s) => ({ header: s.name, money: true }))],
      rows: m.lines.weeks.map((w, i) => [shortDay(w), ...m.lines.series.map((s) => s.points[i])]),
    },
    {
      sheet: 'Payment mix', title: 'How customers pay at each outlet',
      columns: [{ header: 'Outlet' }, { header: 'Payment type' }, { header: 'Share of sales (%)' }, { header: 'Amount', money: true }],
      rows: m.mix.flatMap((o) => o.parts.map((p) => [o.name, p.label, p.pct, p.cents])),
    },
  ]
}

// Section: All sections | the tabs asked for, each with its charts and suggestions
/**
 * The sections for the tabs asked for (only those the loaded data has).
 * @param {Record<string, any>} loaded from loadInsights
 * @param {string[]} tabs
 * @returns {Section[]}
 */
export function insightsSections(loaded, tabs) {
  /** @type {Section[]} */
  const out = []
  for (const tab of tabs) {
    const m = loaded[tab]
    if (!m) continue
    const charts = tab === 'overview' ? overviewCharts(m) : tab === 'patterns' ? patternsCharts(m) : tab === 'payments' ? paymentsCharts(m) : outletsCharts(m)
    out.push({ tab, title: TAB_TITLES[/** @type {keyof typeof TAB_TITLES} */ (tab)], charts: [...charts, suggestionsChart((tab === 'overview' ? loaded.overviewSuggestions : null) ?? loaded.suggestions ?? [], tab)] })
  }
  return out
}
