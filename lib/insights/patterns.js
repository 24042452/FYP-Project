// Feature: Insights | works out the Sales patterns tab
// Insights > Sales patterns: the extras on top of the v1 model (buildInsightsModel): a weekday x hour heat map,
// this month's estimate and the average spend per sale on each weekday. Pure.
import { addDays, dayOfWeek, monthEnd, monthStart } from '../dates.js'
import { formatSGD } from '../money.js'
import { hourLabel } from './model.js'

/** @typedef {import('../metrics/summary.js').DailySalesRow} DailySalesRow */

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']

// Section: Helpers | hour spans like 12–1 pm and how often each weekday occurs
/** "12–1 pm", "11 am–12 pm" @param {number} h */
function hourSpan(h) {
  const a = hourLabel(h)
  const b = hourLabel(h + 1)
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`
}

/** How often each weekday occurs from..to. @param {string} from @param {string} to */
function occurrences(from, to) {
  const occ = Array(7).fill(0)
  for (let d = from; d <= to; d = addDays(d, 1)) occ[dayOfWeek(d)] += 1
  return occ
}

// Section: Month estimate | sales so far plus the usual sales for each day left
/**
 * This month's sales so far (to yesterday) plus, for today and each day left, the average for that weekday
 * over the last 4 full weeks. Null when there were no sales in those 4 weeks.
 * @param {{rows: DailySalesRow[], today: string}} p `rows` must cover the last 28 days and this month so far
 * @returns {number | null}
 */
export function monthEstimate({ rows, today }) {
  const yesterday = addDays(today, -1)
  const weeksFrom = addDays(today, -28)
  const byWeekday = Array(7).fill(0)
  let recent = 0
  let soFar = 0
  const first = monthStart(today)
  for (const r of rows) {
    if (r.day >= weeksFrom && r.day <= yesterday) {
      byWeekday[dayOfWeek(r.day)] += r.grossCents
      recent += r.grossCents
    }
    if (r.day >= first && r.day <= yesterday) soFar += r.grossCents
  }
  if (recent <= 0) return null
  let rest = 0
  for (let d = today; d <= monthEnd(today); d = addDays(d, 1)) rest += byWeekday[dayOfWeek(d)] / 4
  return Math.round(soFar + rest)
}

/**
 * @param {{
 *   base: ReturnType<typeof import('./model.js').buildInsightsModel>,
 *   rows: DailySalesRow[], heat: {dow: number, hour: number, grossCents: number}[],
 *   today: string, span: {from: string, to: string}, mode: 'live' | 'month',
 * }} p
 */
export function buildPatternsModel({ base, rows, heat, today, span, mode }) {
  const occ = occurrences(span.from, span.to)

  // Section: Heat map shades | average sales per weekday and hour, five shades
  // Heat map: average sales for each weekday and open hour; five shades by where a cell falls among the others.
  const hours = base.hours.bars.map((b) => Number(b.key))
  const sums = new Map(heat.map((h) => [`${h.dow}|${h.hour}`, h.grossCents]))
  const raw = []
  for (let dow = 0; dow < 7; dow++) {
    for (const hour of hours) raw.push({ dow, hour, avgCents: Math.round((sums.get(`${dow}|${hour}`) ?? 0) / Math.max(1, occ[dow])) })
  }
  const sorted = raw.map((c) => c.avgCents).filter((v) => v > 0).sort((a, b) => a - b)
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
  const [q40, q60, q80] = [q(0.4), q(0.6), q(0.8)]
  const cells = raw.map((c) => ({
    ...c,
    level: c.avgCents <= 0 ? 0 : c.avgCents >= q80 ? 4 : c.avgCents >= q60 ? 3 : c.avgCents >= q40 ? 2 : 1,
    tip: `${DAY_SHORT[c.dow]} ${hourSpan(c.hour)}: ${c.avgCents > 0 ? `${`$${Math.round(c.avgCents / 100).toLocaleString('en-SG')}`} on average` : 'no sales'}`,
  }))

  // Section: Average spend | per sale, by weekday
  // Average spend per sale, by weekday.
  const gross = Array(7).fill(0)
  const sales = Array(7).fill(0)
  for (const r of rows) {
    if (r.day < span.from || r.day > span.to) continue
    gross[dayOfWeek(r.day)] += r.grossCents
    sales[dayOfWeek(r.day)] += r.txnCount - r.failedCount
  }
  const avg = gross.map((g, d) => (sales[d] > 0 ? Math.round(g / sales[d]) : 0))
  const best = avg.indexOf(Math.max(...avg))
  const avgSpend = {
    say: avg[best] > 0 ? `Customers spend the most per visit on ${DAY_NAMES[best]} (${formatSGD(avg[best])}).` : '',
    bars: avg.map((c, d) => ({ key: DAY_SHORT[d], label: DAY_SHORT[d], grossCents: c, highlight: d === best && c > 0, top: c > 0 ? formatSGD(c) : undefined, value: `${DAY_NAMES[d]}: ${formatSGD(c)} per sale on average` })),
  }

  // Section: Sales by month | the trend, plus the estimate on the live page
  const est = mode === 'live' ? monthEstimate({ rows, today }) : null
  // A finished month (Reports) ends the trend: no empty "so far" month after it.
  const trend =
    mode === 'month'
      ? { ...base.trend, bars: base.trend.bars.filter((b) => !b.partial), note: base.trend.note.replace(/^[^.]* so far \(to [^)]*\) is striped\.\s*/, '') }
      : base.trend
  return {
    trend,
    heat: { hours, cells },
    estimate: est === null ? null : { cents: est, label: 'Estimate, not a promise' },
    avgSpend,
  }
}
