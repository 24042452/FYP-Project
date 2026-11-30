// Feature: Insights | today / this week / this month and what to compare them with
// Insights Overview periods: today, this week or this month, against the one before. Pure: the time comes in
// as an ISO string and is read in Singapore time.
import { addDays, addMonths, dayOfWeek, monthEnd, monthStart, sgtDate, sgtHour } from '../dates.js'
import { monthName } from '../recon/reconcile.js'

/** @typedef {'day' | 'week' | 'month'} Period */
/** @typedef {{from: string, to: string}} Span */

export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// Section: Day / Week / Month periods | what this period covers and what it is compared with
/** @param {unknown} v @returns {Period} */
export function parsePeriod(v) {
  return v === 'week' || v === 'month' ? v : 'day'
}

/**
 * The days "this" period covers so far, the same days before (like for like, for the figures) and the whole
 * period before (for the grey chart bars).
 * Day: today vs the same weekday last week. Week: Monday..today vs the same days last week. Month: the 1st..today
 * vs the same day numbers last month, capped at that month's last day.
 * @param {Period} period
 * @param {string} nowIso
 * @returns {{today: string, hour: number, curr: Span, prev: Span, prevFull: Span, labels: {this: string, before: string}}}
 */
export function overviewWindow(period, nowIso) {
  const today = sgtDate(nowIso)
  const hour = sgtHour(nowIso)
  // Section: Week | Monday to today vs the same days last week
  if (period === 'week') {
    const monday = addDays(today, -dayOfWeek(today))
    const lastMonday = addDays(monday, -7)
    return {
      today, hour,
      curr: { from: monday, to: today },
      prev: { from: lastMonday, to: addDays(today, -7) },
      prevFull: { from: lastMonday, to: addDays(monday, -1) },
      labels: { this: 'This week', before: 'Last week' },
    }
  }
  // Section: Month | the 1st to today vs the same days last month
  if (period === 'month') {
    const first = monthStart(today)
    const prevFirst = addMonths(first, -1)
    const prevLast = monthEnd(prevFirst)
    const sameDay = `${prevFirst.slice(0, 8)}${today.slice(8)}`
    return {
      today, hour,
      curr: { from: first, to: today },
      prev: { from: prevFirst, to: sameDay < prevLast ? sameDay : prevLast },
      prevFull: { from: prevFirst, to: prevLast },
      labels: { this: monthName(first), before: monthName(prevFirst) },
    }
  }
  // Section: Day | today vs the same weekday last week
  const before = addDays(today, -7)
  return {
    today, hour,
    curr: { from: today, to: today },
    prev: { from: before, to: before },
    prevFull: { from: before, to: before },
    labels: { this: 'Today', before: `Last ${WEEKDAY_NAMES[dayOfWeek(today)]}` },
  }
}

// Section: Change in words | ▲ 12%, ▼ 10%, New, No change
/** One decimal, without a trailing ".0". @param {number} x */
const oneDp = (x) => String(Math.round(x * 10) / 10)

/**
 * A change in words: "▲ 12%", "▼ 10%", "New" (nothing before) or "No change". Never Infinity or NaN.
 * @param {number} curr
 * @param {number} prev
 * @returns {{pct: number | null, text: string, dir: 'up' | 'down' | 'flat' | 'new'}}
 */
export function pctChange(curr, prev) {
  if (!prev) return curr > 0 ? { pct: null, text: 'New', dir: 'new' } : { pct: null, text: 'No change', dir: 'flat' }
  const pct = Math.round(((curr - prev) * 1000) / prev) / 10
  if (pct === 0) return { pct: 0, text: 'No change', dir: 'flat' }
  return { pct, text: `${pct > 0 ? '▲' : '▼'} ${oneDp(Math.abs(pct))}%`, dir: pct > 0 ? 'up' : 'down' }
}
