// Feature: Insights | the suggestion rules (what to do next)
// Insights suggestions: fixed rules over summary figures. Each rule has a threshold and says nothing below it,
// so normal data never gives a worrying message. Pure.
import { formatSGD } from '../money.js'
import { FAILURE_CODES } from '../failure-codes.js'
import { hourLabel } from './model.js'
import { pctChange } from './periods.js'

/**
 * @typedef {{id: string, tab: 'overview' | 'patterns' | 'payments' | 'outlets', title: string, text: string, href?: string, weight: number}} Suggestion
 * @typedef {{
 *   quiet: {start: number, end: number, share: number} | null,
 *   mix: {channel: string, label: string, pct: number}[],
 *   fees: {curr: number, prev: number, salesCurr: number, salesPrev: number, topChannelLabel: string} | null,
 *   failed: {rate: number, topCode: string | null} | null,
 *   bestDay: {name: string, abovePct: number} | null,
 *   outlets: {name: string, tag: 'needs_look' | null, why: string | null}[],
 *   refunds: {curr: {count: number, cents: number}, prev: {count: number, cents: number}} | null,
 *   monthTrack: {estimateCents: number, lastMonthCents: number, lastMonthName: string} | null,
 * }} Summary
 */

// Section: Suggestion order | most important first
const WEIGHT = { failed_payments: 90, outlet_needs_look: 80, refunds_rising: 70, fees_rising: 60, quiet_time: 50, month_on_track: 40, main_payment: 30, best_day: 20 }

// Section: Needs a look rule for outlets
/**
 * "Needs a look": sales down 10% or more on the period before, or more than 5% of payments failed.
 * @param {{grossCents: number, attempts: number, failed: number}} curr
 * @param {number} prevGrossCents
 * @returns {{tag: 'needs_look' | null, why: string | null}}
 */
export function tagOutlet(curr, prevGrossCents) {
  const ch = pctChange(curr.grossCents, prevGrossCents)
  if (ch.pct !== null && ch.pct <= -10) return { tag: 'needs_look', why: `Sales down ${ch.text.replace('▼ ', '')} on the period before.` }
  const rate = curr.attempts > 0 ? curr.failed / curr.attempts : 0
  if (rate > 0.05) return { tag: 'needs_look', why: `${Math.round(rate * 1000) / 10}% of payments failed.` }
  return { tag: null, why: null }
}

// Section: Tips for the main payment type
/** How to make a payment type easy to use. @param {string} channel */
function easyTip(channel) {
  if (channel === 'nets_qr' || channel === 'sgqr') return 'Keep the QR standee at the counter where customers can see it.'
  if (channel === 'card') return 'Keep the terminal ready so customers can tap straight away.'
  return 'Show customers they can pay this way, for example on your menu or website.'
}

/**
 * @param {Summary} s
 * @returns {Suggestion[]} most important first
 */
export function buildSuggestions(s) {
  /** @type {Suggestion[]} */
  const out = []
  const add = (/** @type {Omit<Suggestion, 'weight'>} */ x) => out.push({ ...x, weight: WEIGHT[/** @type {keyof typeof WEIGHT} */ (x.id)] })

  // Section: Failed payments suggestion | 3% or more failed
  if (s.failed && s.failed.rate >= 0.03) {
    const why = s.failed.topCode ? FAILURE_CODES[s.failed.topCode] : undefined
    add({
      id: 'failed_payments', tab: 'payments', href: '/transactions?status=failed',
      title: `${Math.round(s.failed.rate * 1000) / 10}% of payments failed`,
      text: why ? `Most often: ${why.plain} ${why.action}` : 'See which payments failed and why.',
    })
  }

  // Section: Outlet needs a look suggestion
  for (const o of s.outlets) {
    if (o.tag !== 'needs_look') continue
    add({ id: 'outlet_needs_look', tab: 'outlets', href: '/insights?tab=outlets', title: `${o.name} needs a look`, text: o.why ?? 'Compare it with your other outlets.' })
  }

  // Section: Refunds suggestion | refunds started, or up 25% or more
  // Measured by amount, like the Refunds figure on the Payments tab; at least 5 refunds so one or two never alarm.
  if (s.refunds && s.refunds.curr.count >= 5) {
    const ch = pctChange(s.refunds.curr.cents, s.refunds.prev.cents)
    const text = `${s.refunds.curr.count} refunds (${formatSGD(s.refunds.curr.cents)}). Check what is being refunded and why.`
    if (ch.dir === 'new') add({ id: 'refunds_rising', tab: 'payments', href: '/disputes', title: `Refunds have started: ${s.refunds.curr.count} so far`, text })
    else if (ch.pct !== null && ch.pct >= 25) add({ id: 'refunds_rising', tab: 'payments', href: '/disputes', title: `Refunds are up ${ch.text.replace('▲ ', '')}`, text })
  }

  // Section: NETS fees rose suggestion
  if (s.fees && s.fees.prev > 0) {
    const fees = pctChange(s.fees.curr, s.fees.prev)
    const sales = pctChange(s.fees.salesCurr, s.fees.salesPrev)
    if (fees.pct !== null && fees.pct >= 10 && (sales.pct ?? 0) < fees.pct) {
      add({
        id: 'fees_rising', tab: 'payments',
        title: `NETS fees rose ${fees.text.replace('▲ ', '')}`,
        text: `Sales changed ${sales.text === 'No change' ? 'very little' : `by ${sales.text.replace('▲ ', '+').replace('▼ ', '−')}`}. Most of the rise in fees came from ${s.fees.topChannelLabel}.`,
      })
    }
  }

  // Section: Quiet time suggestion
  if (s.quiet) {
    add({
      id: 'quiet_time', tab: 'patterns', href: '/campaigns?view=own',
      title: `${hourLabel(s.quiet.start)} to ${hourLabel(s.quiet.end)} is quiet`,
      text: `Only ${Math.max(1, Math.round(s.quiet.share))}% of your sales. A deal at that time could bring more customers in.`,
    })
  }

  // Section: On track this month suggestion
  if (s.monthTrack && s.monthTrack.lastMonthCents > 0) {
    const ch = pctChange(s.monthTrack.estimateCents, s.monthTrack.lastMonthCents)
    if (ch.pct !== null && Math.abs(ch.pct) >= 5) {
      add({
        id: 'month_on_track', tab: 'patterns',
        title: `On track for about $${(Math.round(s.monthTrack.estimateCents / 100000) * 1000).toLocaleString('en-SG')} this month`,
        text: `About ${Math.abs(Math.round(ch.pct))}% ${ch.pct > 0 ? 'more' : 'less'} than ${s.monthTrack.lastMonthName}. This is an estimate, not a promise.`,
      })
    }
  }

  // Section: Main payment type suggestion
  const top = s.mix[0]
  if (top && top.pct >= 40) {
    add({ id: 'main_payment', tab: 'payments', href: '/offers', title: `${top.label} is ${top.pct}% of your sales`, text: easyTip(top.channel) })
  }

  // Section: Best day suggestion
  if (s.bestDay && s.bestDay.abovePct >= 15) {
    add({
      id: 'best_day', tab: 'patterns',
      title: `${s.bestDay.name}s are your best day`,
      text: `About ${Math.round(s.bestDay.abovePct)}% more than other days. Plan staff and stock for it.`,
    })
  }

  return out.sort((a, b) => b.weight - a.weight)
}
