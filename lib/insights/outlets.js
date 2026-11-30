// Feature: Insights | works out the Outlets tab
// Insights > Outlets: how each outlet is doing (month-end view for a business with several outlets). Pure.
import { addDays } from '../dates.js'
import { pctChange } from './periods.js'
import { mixOf } from './overview.js'
import { tagOutlet } from './suggestions.js'

const DAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']

// Section: Share of sales | whole-number percentages that add up to 100
/** Whole-number shares that add up to 100 (largest remainder). @param {number[]} values */
function shares(values) {
  const total = values.reduce((t, v) => t + v, 0)
  if (total <= 0) return values.map(() => 0)
  const exact = values.map((v) => (v * 100) / total)
  const out = exact.map(Math.floor)
  let left = 100 - out.reduce((t, v) => t + v, 0)
  for (const i of exact.map((v, i) => i).sort((a, b) => exact[b] - Math.floor(exact[b]) - (exact[a] - Math.floor(exact[a])))) {
    if (left <= 0) break
    out[i] += 1
    left -= 1
  }
  return out
}

/**
 * @param {{
 *   stats: {id: string, name: string, grossCents: number, successes: number, attempts: number, failed: number}[],
 *   prevStats: {id: string, grossCents: number}[],
 *   weekly: {outletId: string, weekStart: string, grossCents: number}[],
 *   channels: {outletId: string, channel: string, grossCents: number}[],
 *   weekdays: {outletId: string, dow: number, grossCents: number}[],
 *   span?: {from: string, to: string} | null,
 * }} p
 */
export function buildOutletsModel({ stats, prevStats, weekly, channels, weekdays, span = null }) {
  const sorted = [...stats].sort((a, b) => b.grossCents - a.grossCents || a.name.localeCompare(b.name))
  const prev = new Map(prevStats.map((o) => [o.id, o.grossCents]))
  const share = shares(sorted.map((o) => o.grossCents))
  const topId = sorted[0]?.grossCents > 0 ? sorted[0].id : null

  // Section: How each outlet is doing | sales, change, share, average spend, failed, tags, busiest day
  const rows = sorted.map((o, i) => {
    const look = tagOutlet(o, prev.get(o.id) ?? 0)
    const days = weekdays.filter((w) => w.outletId === o.id && w.grossCents > 0).sort((a, b) => b.grossCents - a.grossCents)
    return {
      id: o.id,
      name: o.name,
      grossCents: o.grossCents,
      change: pctChange(o.grossCents, prev.get(o.id) ?? 0),
      sharePct: share[i],
      successes: o.successes,
      avgSpendCents: o.successes > 0 ? Math.round(o.grossCents / o.successes) : 0,
      failedRate: o.attempts > 0 ? Math.round((o.failed * 1000) / o.attempts) / 10 : 0,
      tags: /** @type {('top' | 'needs_look')[]} */ ([...(o.id === topId ? ['top'] : []), ...(look.tag ? ['needs_look'] : [])]),
      why: look.why,
      busiestDay: days[0] ? DAY_NAMES[days[0].dow] : null,
    }
  })

  // Section: Sales by week | one line per outlet
  // Whole weeks only (Monday to Sunday inside the period): a part-week would look like a drop.
  const whole = (/** @type {string} */ w) => !span || (w >= span.from && addDays(w, 6) <= span.to)
  const weeks = [...new Set(weekly.map((w) => w.weekStart))].filter(whole).sort()
  const lines = {
    weeks,
    series: rows.map((o) => ({
      id: o.id,
      name: o.name,
      points: weeks.map((wk) => weekly.find((w) => w.outletId === o.id && w.weekStart === wk)?.grossCents ?? 0),
    })),
  }

  // Section: How customers pay at each outlet
  const mix = rows.map((o) => ({
    id: o.id,
    name: o.name,
    parts: mixOf(channels.filter((c) => c.outletId === o.id).map((c) => ({ day: '', channel: /** @type {any} */ (c.channel), grossCents: c.grossCents, txnCount: 0, failedCount: 0 }))),
  }))

  // Section: Headline sentence | which outlet brings in the most
  const top = rows[0]
  return {
    say: top && top.grossCents > 0 ? `${top.name} brings in ${top.sharePct}% of your sales.` : '',
    rows,
    lines,
    mix,
  }
}
