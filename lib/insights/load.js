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

/**
 * @typedef {'overview' | 'patterns' | 'payments' | 'outlets'} Tab
 * @typedef {{from: string, to: string}} Span
 */

export const TABS = /** @type {const} */ (['overview', 'patterns', 'payments', 'outlets'])

/** @param {unknown} v @returns {Tab} */
export function parseTab(v) {
  return TABS.includes(/** @type {any} */ (v)) ? /** @type {Tab} */ (v) : 'overview'
}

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

/**
 * The figures behind the suggestion rules, over one span (and the span before).
 * @param {{merchantId: string, outletId: string | null, range: import('./model.js').RangeKey, today: string, span: Span, prev: Span, withOutlets: boolean}} p
 */
async function loadSummary({ merchantId, outletId, range, today, span, prev, withOutlets }) {
  const [rows, heat, stats, prevStats, reasons, refunds, prevRefunds, outlets, prevOutlets] = await Promise.all([
    getDailySales(merchantId, span.from, span.to, outletId),
    getHeatmap(merchantId, span.from, span.to, outletId),
    getChannelStats(merchantId, span.from, span.to, outletId),
    getChannelStats(merchantId, prev.from, prev.to, outletId),
    getFailureReasons(merchantId, span.from, span.to, outletId),
    getRefundTotals(merchantId, span.from, span.to, outletId),
    getRefundTotals(merchantId, prev.from, prev.to, outletId),
    withOutlets ? getOutletStats(merchantId, span.from, span.to) : Promise.resolve([]),
    withOutlets ? getOutletStats(merchantId, prev.from, prev.to) : Promise.resolve([]),
  ])
  const base = buildInsightsModel({ range, today, rows, heat, span })
  const sum = (list, key) => list.reduce((t, r) => t + r[key], 0)
  const attempts = sum(stats, 'attempts')
  // The payment type whose fees grew the most explains a rise in fees.
  const feeGrowth = stats
    .map((s) => ({ channel: s.channel, grew: s.feeCents - (prevStats.find((p) => p.channel === s.channel)?.feeCents ?? 0) }))
    .sort((a, b) => b.grew - a.grew)[0]
  const prevGross = new Map(prevOutlets.map((o) => [o.id, o.grossCents]))
  return {
    base,
    summary: {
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
      monthTrack: null,
    },
  }
}

/**
 * @param {{
 *   merchant: {id: string}, outletId: string | null, tab: Tab | 'all',
 *   period: import('./periods.js').Period, range: import('./model.js').RangeKey, nowIso: string,
 *   month?: string | null,
 * }} p `month` ('YYYY-MM') = a finished calendar month for the Reports page: all outlets, no "today".
 */
export async function loadInsights({ merchant, outletId, tab, period, range, nowIso, month = null }) {
  const merchantId = merchant.id
  const today = sgtDate(nowIso)
  const outlet = month ? null : outletId
  const outletList = outlet ? [] : await listOutlets(merchantId)
  const showOutlets = !outlet && outletList.length >= 2
  const want = (/** @type {Tab} */ t) => tab === 'all' || tab === t

  /** @type {Record<string, any>} */
  const out = { tab, period, range, month, showOutlets }

  // Suggestions: Overview uses the default range (3 months); every other tab its own range; month mode the month.
  const summaryRange = tab === 'overview' ? '3m' : range
  const spans = spansFor({ range: summaryRange, today, month })
  const { summary } = await loadSummary({ merchantId, outletId: outlet, range: summaryRange, today, ...spans, withOutlets: showOutlets })

  if (want('overview')) {
    if (month) {
      const { span, prev } = spansFor({ range, today, month })
      const [currRows, prevRows] = await Promise.all([
        getDailySales(merchantId, span.from, span.to, null),
        getDailySales(merchantId, prev.from, prev.to, null),
      ])
      out.overview = buildOverviewModel({ mode: 'month', month, period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows, prevRows, prevFullRows: prevRows })
    } else {
      const w = overviewWindow(period, nowIso)
      const [todayHours, beforeHours, todayRows, currRows, prevFullRows] = await Promise.all([
        getHourlyStats(merchantId, w.today, outlet),
        getHourlyStats(merchantId, addDays(w.today, -7), outlet),
        getDailySales(merchantId, w.today, w.today, outlet),
        getDailySales(merchantId, w.curr.from, w.curr.to, outlet),
        getDailySales(merchantId, w.prevFull.from, w.prevFull.to, outlet),
      ])
      const prevRows = prevFullRows.filter((r) => r.day >= w.prev.from && r.day <= w.prev.to)
      // Today is part-way through: the matching last day before counts only up to this hour. Week: last week's same
      // weekday (already loaded). Month: the same date last month, when last month has it (else that month is whole).
      const prevLastDayHours =
        period === 'week'
          ? beforeHours
          : period === 'month' && w.prev.to.slice(8) === w.today.slice(8)
            ? await getHourlyStats(merchantId, w.prev.to, outlet)
            : null
      out.overview = buildOverviewModel({ period, nowIso, todayHours, beforeHours, todayRows, currRows, prevRows, prevFullRows, prevLastDayHours })
    }
  }

  if (want('patterns')) {
    const { span } = spansFor({ range, today, month })
    const loadFrom = month ? addMonths(span.from, -6) : insightDates(range, today).loadFrom
    const [rows, heat, outlets] = await Promise.all([
      getDailySales(merchantId, loadFrom < span.from ? loadFrom : span.from, month ? span.to : today, outlet),
      getHeatmap(merchantId, span.from, span.to, outlet),
      showOutlets ? getOutletSales(merchantId, span.from, span.to) : Promise.resolve([]),
    ])
    const base = buildInsightsModel({ range, today: month ? addDays(monthEnd(span.from), 1) : today, rows, heat, outlets, span })
    out.patterns = { ...base, ...buildPatternsModel({ base, rows, heat, today, span, mode: month ? 'month' : 'live' }) }
  }

  if (want('payments')) {
    const { span, prev } = spansFor({ range, today, month })
    const [rows, stats, failures, refunds, prevRefunds] = await Promise.all([
      getDailySales(merchantId, span.from, span.to, outlet),
      getChannelStats(merchantId, span.from, span.to, outlet),
      getFailureReasons(merchantId, span.from, span.to, outlet),
      getRefundTotals(merchantId, span.from, span.to, outlet),
      getRefundTotals(merchantId, prev.from, prev.to, outlet),
    ])
    out.payments = buildPaymentsModel({ rows, span, stats, failures, refunds, prevRefunds })
  }

  if (want('outlets') && showOutlets) {
    const { span, prev } = spansFor({ range, today, month })
    const [stats, prevStats, weekly, channels, weekdays] = await Promise.all([
      getOutletStats(merchantId, span.from, span.to),
      getOutletStats(merchantId, prev.from, prev.to),
      getOutletWeekly(merchantId, span.from, span.to),
      getOutletChannels(merchantId, span.from, span.to),
      getOutletWeekdays(merchantId, span.from, span.to),
    ])
    out.outlets = buildOutletsModel({ stats, prevStats, weekly, channels, weekdays, span })
  }

  // "On track for about $X this month": the last 4 weeks and last month to now (live only).
  if (!month) {
    const lastMonth = addMonths(monthStart(today), -1)
    const weeksFrom = addDays(today, -28)
    const trackRows = await getDailySales(merchantId, weeksFrom < lastMonth ? weeksFrom : lastMonth, today, outlet)
    const estimateCents = monthEstimate({ rows: trackRows, today })
    const lastMonthCents = trackRows.filter((r) => r.day.slice(0, 7) === lastMonth.slice(0, 7)).reduce((t, r) => t + r.grossCents, 0)
    summary.monthTrack = estimateCents === null ? null : { estimateCents, lastMonthCents, lastMonthName: monthName(lastMonth) }
  }

  out.suggestions = buildSuggestions(summary)
  out.monthName = month ? monthName(`${month}-01`) : null
  return out
}
