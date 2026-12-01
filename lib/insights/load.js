// Feature: Insights | loads everything a tab or the full report needs
// Insights: everything a tab (or the full report) needs, loaded once and turned into models. Used by the page
// and by the downloads, so the screen and the files always show the same figures. Server only (uses the
// database); the merchant always comes from the caller's session.
import { addDays, addMonths, monthEnd, monthStart, sgtDate } from '../dates.js'
import { CHANNEL_LABELS } from '../channels.js'
import { monthName } from '../recon/reconcile.js'
import { getDailySales, getHeatmap, getOutletSales } from '../data/sales.js'
import {
  getChannelStats, getFailureReasons, getHourlyStats, getOutletChannels, getOutletStats, getOutletWeekdays, getOutletWeekly, getRefundTotals,
} from '../data/insights.js'
import { listOutlets } from '../data/outlets.js'
import { RANGES, buildInsightsModel, insightDates } from './model.js'
import { overviewWindow } from './periods.js'
import { buildOverviewModel, mixOf } from './overview.js'
import { buildSuggestions, tagOutlet } from './suggestions.js'
import { buildPatternsModel, monthEstimate } from './patterns.js'
import { buildOutletsModel } from './outlets.js'
import { buildPaymentsModel } from './payments.js'
import { buildWeekHeat, parseWeek } from './week-heat.js'

/**
 * @typedef {'overview' | 'patterns' | 'payments' | 'outlets'} Tab
 * @typedef {{from: string, to: string}} Span
 */

export const TABS = /** @type {const} */ (['overview', 'patterns', 'payments', 'outlets'])

/** @param {unknown} v @returns {Tab} */
export function parseTab(v) {
  return TABS.includes(/** @type {any} */ (v)) ? /** @type {Tab} */ (v) : 'overview'
}

// Section: Days covered | the range and the same number of days before
/**
 * The days a tab's charts cover and the same number of days just before (for "rising" and "change" figures).
 * Live: the range (whole weeks ending yesterday). Month mode: the calendar month and the month before.
 * @param {{range: import('./model.js').RangeKey, today: string, month?: string | null}} p
 * @returns {{span: Span, prev: Span}}
 */
export function spansFor({ range, today, month = null }) {
  if (month) {
    const first = `${month}-01`
    const prevFirst = addMonths(first, -1)
    return { span: { from: first, to: monthEnd(first) }, prev: { from: prevFirst, to: monthEnd(prevFirst) } }
  }
  const { from, to } = insightDates(range, today)
  const prevTo = addDays(from, -1)
  return { span: { from, to }, prev: { from: addDays(prevTo, -(RANGES[range].days - 1)), to: prevTo } }
}


// Section: Database lookups, each run once
/**
 * The data functions for one load, each run at most once per set of arguments: the tabs and the suggestions often
 * ask for the same figures (the same days, the same outlet), so a repeat gets the first answer.
 * @param {(key: string) => void} [onQuery] called once per query that really runs (for tests)
 */
function dataFor(onQuery) {
  /** @type {Map<string, Promise<any>>} */
  const seen = new Map()
  /** @template {(...args: any[]) => Promise<any>} F @param {string} name @param {F} fn @returns {F} */
  const once = (name, fn) =>
    /** @type {F} */ (
      (...args) => {
        const key = `${name}(${JSON.stringify(args)})`
        if (!seen.has(key)) {
          onQuery?.(key)
          seen.set(key, fn(...args))
        }
        return /** @type {Promise<any>} */ (seen.get(key))
      }
    )
  return {
    dailySales: once('getDailySales', getDailySales),
    heatmap: once('getHeatmap', getHeatmap),
    outletSales: once('getOutletSales', getOutletSales),
    channelStats: once('getChannelStats', getChannelStats),
    failureReasons: once('getFailureReasons', getFailureReasons),
    hourlyStats: once('getHourlyStats', getHourlyStats),
    refundTotals: once('getRefundTotals', getRefundTotals),
    outletStats: once('getOutletStats', getOutletStats),
    outletWeekly: once('getOutletWeekly', getOutletWeekly),
    outletChannels: once('getOutletChannels', getOutletChannels),
    outletWeekdays: once('getOutletWeekdays', getOutletWeekdays),
    listOutlets: once('listOutlets', listOutlets),
  }
}

// Section: Figures for the suggestions
/**
 * The figures behind the suggestion rules, over one span (and the span before).
 * @param {ReturnType<typeof dataFor>} d
 * @param {{merchantId: string, outletId: string | null, range: import('./model.js').RangeKey, today: string, span: Span, prev: Span, withOutlets: boolean}} p
 */
async function loadSummary(d, { merchantId, outletId, range, today, span, prev, withOutlets }) {
  const [rows, heat, stats, prevStats, reasons, refunds, prevRefunds, outlets, prevOutlets] = await Promise.all([
    d.dailySales(merchantId, span.from, span.to, outletId),
    d.heatmap(merchantId, span.from, span.to, outletId),
    d.channelStats(merchantId, span.from, span.to, outletId),
    d.channelStats(merchantId, prev.from, prev.to, outletId),
    d.failureReasons(merchantId, span.from, span.to, outletId),
    d.refundTotals(merchantId, span.from, span.to, outletId),
    d.refundTotals(merchantId, prev.from, prev.to, outletId),
    withOutlets ? d.outletStats(merchantId, span.from, span.to) : Promise.resolve([]),
    withOutlets ? d.outletStats(merchantId, prev.from, prev.to) : Promise.resolve([]),
  ])
  const base = buildInsightsModel({ range, today, rows, heat, span })
  const sum = (list, key) => list.reduce((t, r) => t + r[key], 0)
  const attempts = sum(stats, 'attempts')
  // The payment type whose fees grew the most (in dollars) is where most of a rise in fees came from.
  const feeGrowth = stats
    .map((s) => ({ channel: s.channel, grew: s.feeCents - (prevStats.find((p) => p.channel === s.channel)?.feeCents ?? 0) }))
    .sort((a, b) => b.grew - a.grew)[0]
  const prevGross = new Map(prevOutlets.map((o) => [o.id, o.grossCents]))
  return {
    quiet: base.raw.quiet,
    mix: mixOf(rows),
    fees: {
      curr: sum(stats, 'feeCents'), prev: sum(prevStats, 'feeCents'),
      salesCurr: sum(stats, 'grossCents'), salesPrev: sum(prevStats, 'grossCents'),
      topChannelLabel: feeGrowth ? CHANNEL_LABELS[/** @type {keyof typeof CHANNEL_LABELS} */ (feeGrowth.channel)] : '',
    },
    failed: attempts > 0 ? { rate: sum(stats, 'failed') / attempts, topCode: reasons[0]?.code ?? null } : null,
    bestDay: base.raw.bestDay,
    outlets: outlets.length >= 2 ? outlets.map((o) => ({ name: o.name, ...tagOutlet(o, prevGross.get(o.id) ?? 0) })) : [],
    refunds: { curr: refunds, prev: prevRefunds },
    monthTrack: /** @type {any} */ (null),
  }
}

/**
 * @param {{
 *   merchant: {id: string}, outletId: string | null, tab: Tab | 'all',
 *   period: import('./periods.js').Period, range: import('./model.js').RangeKey, nowIso: string,
 *   month?: string | null, fallback?: boolean, onQuery?: (key: string) => void, week?: string | null, compare?: boolean,
 * }} p `month` ('YYYY-MM') = a finished calendar month for the Reports page: all outlets, no "today".
 *   `fallback`: when Outlets does not apply, load Overview instead (the page); `out.tab` says which was loaded.
 */
export async function loadInsights({ merchant, outletId, tab: asked, period, range, nowIso, month = null, fallback = false, onQuery, week = null, compare = false }) {
  const d = dataFor(onQuery)
  const merchantId = merchant.id
  const today = sgtDate(nowIso)
  const outlet = month ? null : outletId
  const outletList = outlet ? [] : await d.listOutlets(merchantId)
  const showOutlets = !outlet && outletList.length >= 2
  const tab = fallback && asked === 'outlets' && !showOutlets ? 'overview' : asked
  const want = (/** @type {Tab} */ t) => tab === 'all' || tab === t

  /** @type {Record<string, any>} */
  const out = { tab, period, range, month, showOutlets }

  // Section: Which range the suggestions use
  // Suggestions: Overview uses the default range (3 months), every other tab its own range, month mode the month.
  // The full report needs both: the Overview section's top 3 (3 months) and the other sections' (the range).
  const summaryFor = (/** @type {import('./model.js').RangeKey} */ r) =>
    loadSummary(d, { merchantId, outletId: outlet, range: r, today, ...spansFor({ range: r, today, month }), withOutlets: showOutlets })
  const summaryRange = tab === 'overview' ? '3m' : range
  const summary = await summaryFor(summaryRange)
  const overviewSummary = tab === 'all' && !month && summaryRange !== '3m' ? await summaryFor('3m') : summary

  // Section: Overview tab | Money in today and the Day / Week / Month comparison
  if (want('overview')) {
    if (month) {
      const { span, prev } = spansFor({ range, today, month })
      const [currRows, prevRows] = await Promise.all([d.dailySales(merchantId, span.from, span.to, null), d.dailySales(merchantId, prev.from, prev.to, null)])
      out.overview = buildOverviewModel({ mode: 'month', month, period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows, prevRows, prevFullRows: prevRows })
    } else {
      const w = overviewWindow(period, nowIso)
      const [todayHours, beforeHours, todayRows, currRows, prevFullRows] = await Promise.all([
        d.hourlyStats(merchantId, w.today, outlet),
        d.hourlyStats(merchantId, addDays(w.today, -7), outlet),
        d.dailySales(merchantId, w.today, w.today, outlet),
        d.dailySales(merchantId, w.curr.from, w.curr.to, outlet),
        d.dailySales(merchantId, w.prevFull.from, w.prevFull.to, outlet),
      ])
      const prevRows = prevFullRows.filter((r) => r.day >= w.prev.from && r.day <= w.prev.to)
      // Today is part-way through: the matching last day before counts only up to now. Week: last week's same weekday
      // (already loaded). Month: the same date last month, when last month has it (otherwise that month is whole).
      const prevLastDayHours =
        period === 'week'
          ? beforeHours
          : period === 'month' && w.prev.to.slice(8) === w.today.slice(8)
            ? await d.hourlyStats(merchantId, w.prev.to, outlet)
            : null
      out.overview = buildOverviewModel({ period, nowIso, todayHours, beforeHours, todayRows, currRows, prevRows, prevFullRows, prevLastDayHours })
    }
  }

  // Section: Sales patterns tab | including Sales by hour for a real week
  if (want('patterns')) {
    const { span } = spansFor({ range, today, month })
    const loadFrom = month ? addMonths(span.from, -12) : insightDates(range, today).loadFrom
    const [rows, heat, outlets] = await Promise.all([
      d.dailySales(merchantId, loadFrom < span.from ? loadFrom : span.from, month ? span.to : today, outlet),
      d.heatmap(merchantId, span.from, span.to, outlet),
      showOutlets ? d.outletSales(merchantId, span.from, span.to) : Promise.resolve([]),
    ])
    const base = buildInsightsModel({ range, today: month ? addDays(monthEnd(span.from), 1) : today, rows, heat, outlets, span })
    out.patterns = { ...base, ...buildPatternsModel({ base, rows, heat, today, span, mode: month ? 'month' : 'live' }) }
    // "Sales by hour": a real week (this week by default, live), or the month's average week for Reports.
    if (month) {
      const avg = out.patterns.heat.cells.map((c) => ({ dow: c.dow, hour: c.hour, grossCents: c.avgCents }))
      out.patterns.weekHeat = buildWeekHeat({ hours: out.patterns.heat.hours, weeks: [{ monday: null, heat: avg }], nowIso, mode: 'month', monthLabel: monthName(span.from) })
    } else {
      const monday = parseWeek(week, today)
      const mondays = compare ? [monday, addDays(monday, -7)] : [monday]
      const heats = await Promise.all(mondays.map((m) => d.heatmap(merchantId, m, addDays(m, 6), outlet)))
      out.patterns.weekHeat = buildWeekHeat({ hours: out.patterns.heat.hours, weeks: mondays.map((m, i) => ({ monday: m, heat: heats[i] })), nowIso })
      out.week = monday
      out.compare = compare
    }
  }

  // Section: Payments tab
  if (want('payments')) {
    const { span, prev } = spansFor({ range, today, month })
    const [rows, stats, failures, refunds, prevRefunds] = await Promise.all([
      d.dailySales(merchantId, span.from, span.to, outlet),
      d.channelStats(merchantId, span.from, span.to, outlet),
      d.failureReasons(merchantId, span.from, span.to, outlet),
      d.refundTotals(merchantId, span.from, span.to, outlet),
      d.refundTotals(merchantId, prev.from, prev.to, outlet),
    ])
    out.payments = buildPaymentsModel({ rows, span, stats, failures, refunds, prevRefunds })
  }

  // Section: Outlets tab
  if (want('outlets') && showOutlets) {
    const { span, prev } = spansFor({ range, today, month })
    const [stats, prevStats, weekly, channels, weekdays] = await Promise.all([
      d.outletStats(merchantId, span.from, span.to),
      d.outletStats(merchantId, prev.from, prev.to),
      d.outletWeekly(merchantId, span.from, span.to),
      d.outletChannels(merchantId, span.from, span.to),
      d.outletWeekdays(merchantId, span.from, span.to),
    ])
    out.outlets = buildOutletsModel({ stats, prevStats, weekly, channels, weekdays, span })
  }

  // Section: On track this month | month estimate for the suggestion
  // "On track for about $X this month" (live only): only Overview's top 3 and Sales patterns show it.
  if (!month && (want('overview') || want('patterns'))) {
    const lastMonth = addMonths(monthStart(today), -1)
    const weeksFrom = addDays(today, -28)
    const trackRows = await d.dailySales(merchantId, weeksFrom < lastMonth ? weeksFrom : lastMonth, today, outlet)
    const estimateCents = monthEstimate({ rows: trackRows, today })
    const lastMonthCents = trackRows.filter((r) => r.day.slice(0, 7) === lastMonth.slice(0, 7)).reduce((t, r) => t + r.grossCents, 0)
    const track = estimateCents === null ? null : { estimateCents, lastMonthCents, lastMonthName: monthName(lastMonth) }
    summary.monthTrack = track
    overviewSummary.monthTrack = track
  }

  // Section: Suggestions
  out.suggestions = buildSuggestions(summary)
  out.overviewSuggestions = overviewSummary === summary ? out.suggestions : buildSuggestions(overviewSummary)
  out.monthName = month ? monthName(`${month}-01`) : null
  return out
}
