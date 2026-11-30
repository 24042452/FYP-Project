// Feature: Insights | works out the Payments tab
// Insights > Payments: how customers pay, how that changes week by week, average spend and failed payments per
// type, NETS fees and refunds. Pure.
import { addDays, dayOfWeek } from '../dates.js'
import { CHANNEL_LABELS } from '../channels.js'
import { FAILURE_CODES } from '../failure-codes.js'
import { mixOf } from './overview.js'
import { pctChange } from './periods.js'

/** @typedef {import('../metrics/summary.js').DailySalesRow} DailySalesRow */

/** @param {string} channel */
const label = (channel) => CHANNEL_LABELS[/** @type {keyof typeof CHANNEL_LABELS} */ (channel)] ?? channel
/** One decimal. @param {number} x */
const oneDp = (x) => Math.round(x * 10) / 10

/**
 * @param {{
 *   rows: DailySalesRow[], span: {from: string, to: string},
 *   stats: {channel: string, attempts: number, successes: number, grossCents: number, feeCents: number, failed: number}[],
 *   failures: {code: string, count: number}[],
 *   refunds: {count: number, cents: number}, prevRefunds: {count: number, cents: number},
 * }} p
 */
export function buildPaymentsModel({ rows, span, stats, failures, refunds, prevRefunds }) {
  // Section: How customers pay | share of sales by payment type
  const inSpan = rows.filter((r) => r.day >= span.from && r.day <= span.to)
  const mix = mixOf(inSpan)

  // Section: How customers pay, week by week | weekly sales split by payment type
  // Each payment type per whole week (Monday to Sunday inside the period).
  /** @type {Map<string, Map<string, number>>} */
  const byWeek = new Map()
  for (const r of inSpan) {
    const monday = addDays(r.day, -dayOfWeek(r.day))
    if (monday < span.from || addDays(monday, 6) > span.to) continue
    const wk = byWeek.get(monday) ?? new Map()
    wk.set(r.channel, (wk.get(r.channel) ?? 0) + r.grossCents)
    byWeek.set(monday, wk)
  }
  const weeks = [...byWeek.keys()].sort()
  const overTime = {
    weeks,
    series: mix.map((m) => ({ channel: m.channel, label: m.label, cents: weeks.map((w) => byWeek.get(w)?.get(m.channel) ?? 0) })),
  }

  // Section: Average spend, Failed payments, NETS fees and Refunds | per payment type
  const shown = [...stats].filter((s) => s.attempts > 0 || s.grossCents > 0).sort((a, b) => b.grossCents - a.grossCents)
  const attempts = stats.reduce((t, s) => t + s.attempts, 0)
  const failed = stats.reduce((t, s) => t + s.failed, 0)

  return {
    mix,
    say: mix[0] ? `Customers pay most with ${mix[0].label} (${mix[0].pct}% of sales).` : '',
    overTime,
    avgSpend: shown.map((s) => ({ channel: s.channel, label: label(s.channel), cents: s.successes > 0 ? Math.round(s.grossCents / s.successes) : 0 })),
    failed: {
      rate: attempts > 0 ? failed / attempts : 0,
      count: failed,
      byChannel: shown.map((s) => ({ channel: s.channel, label: label(s.channel), rate: s.attempts > 0 ? oneDp((s.failed * 100) / s.attempts) : 0 })),
      reasons: failures.slice(0, 3).map((f) => {
        const known = FAILURE_CODES[f.code]
        return { code: f.code, plain: known?.plain ?? 'Other reason', action: known?.action ?? 'See the payment for details.', count: f.count }
      }),
    },
    fees: shown.map((s) => ({ channel: s.channel, label: label(s.channel), cents: s.feeCents, pctOfSales: s.grossCents > 0 ? oneDp((s.feeCents * 100) / s.grossCents) : 0 })),
    refunds: { count: refunds.count, cents: refunds.cents, change: pctChange(refunds.cents, prevRefunds.cents) },
  }
}
