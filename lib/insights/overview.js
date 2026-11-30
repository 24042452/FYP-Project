// Feature: Insights | works out the Overview tab (money in today, comparisons)
// Insights Overview: money in today and how customers paid, plus today / this week / this month against the one
// before (chart and three figures). Pure: the loader passes the rows and the time.
import { addDays, dayOfWeek, monthEnd } from '../dates.js'
import { formatSGD } from '../money.js'
import { CHANNELS, CHANNEL_LABELS } from '../channels.js'
import { monthName, shortDay } from '../recon/reconcile.js'
import { WEEKDAY_NAMES, overviewWindow, pctChange } from './periods.js'

/**
 * @typedef {import('../metrics/summary.js').DailySalesRow} DailySalesRow
 * @typedef {{hour: number, grossCents: number, successes: number, feeCents: number}} HourRow
 * @typedef {{key: string, label: string, thisCents: number, beforeCents: number, future: boolean, tip: string}} CompareBar
 * @typedef {{cents: number, change: ReturnType<typeof pctChange>}} Tile
 */

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Section: Helpers | hour names and totals
/** '8am', '12pm', '3pm' @param {number} h */
export const hourName = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`

/** Totals of hour rows. @param {HourRow[]} rows */
function hourTotals(rows) {
  return rows.reduce((t, r) => ({ cents: t.cents + r.grossCents, count: t.count + r.successes, fees: t.fees + r.feeCents }), { cents: 0, count: 0, fees: 0 })
}

/** Totals of daily rows (successful payments = attempts − failed). @param {DailySalesRow[]} rows */
function dayTotals(rows) {
  return rows.reduce(
    (t, r) => ({ cents: t.cents + r.grossCents, count: t.count + r.txnCount - r.failedCount, fees: t.fees + (r.feeCents ?? 0) }),
    { cents: 0, count: 0, fees: 0 },
  )
}

// Section: Figure tiles | Sales, Average spend, NETS fees
/** @param {{cents: number, count: number, fees: number}} a @param {{cents: number, count: number, fees: number}} b */
function tiles(a, b) {
  const avg = (t) => (t.count > 0 ? Math.round(t.cents / t.count) : 0)
  return {
    sales: { cents: a.cents, change: pctChange(a.cents, b.cents) },
    avgSpend: { cents: avg(a), change: pctChange(avg(a), avg(b)) },
    fees: { cents: a.fees, change: pctChange(a.fees, b.fees) },
  }
}

// Section: How customers pay | share of sales per payment type, adding up to 100
/**
 * Shares that add up to exactly 100 (largest remainder), biggest first.
 * @param {DailySalesRow[]} rows
 * @returns {{channel: string, label: string, pct: number, cents: number}[]}
 */
export function mixOf(rows) {
  /** @type {Map<string, number>} */
  const by = new Map()
  for (const r of rows) by.set(r.channel, (by.get(r.channel) ?? 0) + r.grossCents)
  const total = [...by.values()].reduce((t, c) => t + c, 0)
  if (total <= 0) return []
  const parts = CHANNELS.filter((c) => (by.get(c) ?? 0) > 0).map((c) => {
    const exact = ((by.get(c) ?? 0) * 100) / total
    return { channel: c, label: CHANNEL_LABELS[c], cents: by.get(c) ?? 0, pct: Math.floor(exact), rest: exact - Math.floor(exact) }
  })
  let left = 100 - parts.reduce((t, p) => t + p.pct, 0)
  for (const p of [...parts].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break
    p.pct += 1
    left -= 1
  }
  return parts.sort((a, b) => b.cents - a.cents).map(({ channel, label, pct, cents }) => ({ channel, label, pct, cents }))
}

/** Sum of daily rows per day. @param {DailySalesRow[]} rows */
function byDay(rows) {
  /** @type {Map<string, number>} */
  const m = new Map()
  for (const r of rows) m.set(r.day, (m.get(r.day) ?? 0) + r.grossCents)
  return m
}

// Section: Month bars | each week of the month next to the month before
/**
 * Bars for weeks of a month: 1–7, 8–14, 15–21, 22–28 and 29–end when the month has it.
 * @param {string} first 1st of the month @param {DailySalesRow[]} rows @param {DailySalesRow[]} beforeRows
 * @param {number | null} todayDay day number of today (later weeks are "to come"), or null for a finished month
 * @param {{this: string, before: string}} labels
 * @returns {CompareBar[]}
 */
function monthBars(first, rows, beforeRows, todayDay, labels) {
  const last = Number(monthEnd(first).slice(8))
  const beforeLast = Number(addDays(first, -1).slice(8)) // the month before's last day
  // The 29-to-end week is kept when either month has those days (February still shows January's 29th to 31st).
  const starts = [1, 8, 15, 22, 29].filter((s) => s <= Math.max(last, beforeLast))
  const sumWeek = (list, s) => list.filter((r) => { const d = Number(r.day.slice(8)); return d >= s && (s === 29 || d < s + 7) }).reduce((t, r) => t + r.grossCents, 0)
  return starts.map((s) => {
    const thisHas = s <= last
    const end = s === 29 ? (thisHas ? last : beforeLast) : s + 6
    const label = `${s}–${end}`
    const future = todayDay !== null && s > todayDay && thisHas
    const thisCents = future || !thisHas ? 0 : sumWeek(rows, s)
    const beforeCents = sumWeek(beforeRows, s)
    // The end week can cover different days in each month: name each month's own days.
    const beforeName = s === 29 && beforeLast !== end ? `${labels.before} 29–${beforeLast}` : labels.before
    const thisPart = !thisHas ? `${labels.this} has no days ${label}` : future ? 'still to come' : `${labels.this} ${formatSGD(thisCents)}`
    return {
      key: label, label, thisCents, beforeCents, future,
      tip: `Days ${label}: ${thisPart} · ${beforeName} ${formatSGD(beforeCents)}`,
    }
  })
}

/**
 * @param {{
 *   period: import('./periods.js').Period, nowIso?: string, mode?: 'live' | 'month', month?: string,
 *   todayHours: HourRow[], beforeHours: HourRow[], todayRows: DailySalesRow[], prevLastDayHours?: HourRow[] | null,
 *   currRows: DailySalesRow[], prevRows: DailySalesRow[], prevFullRows: DailySalesRow[],
 * }} input
 * In 'month' mode (a finished calendar month, Reports) `currRows` is the whole month and `prevRows` the whole
 * month before; there is no "today".
 */
export function buildOverviewModel({ period, nowIso = new Date(0).toISOString(), mode = 'live', month, todayHours, beforeHours, todayRows, currRows, prevRows, prevFullRows, prevLastDayHours = null }) {
  // Section: Month at a glance (Reports) | a finished month, no today
  if (mode === 'month') {
    const first = `${month}-01`
    const prevFirst = addDays(first, -1).slice(0, 8) + '01'
    const labels = { this: monthName(first), before: monthName(prevFirst) }
    return {
      period: /** @type {const} */ ('month'),
      title: 'The month at a glance',
      how: `How to read this: each week of ${labels.this} next to the same days of ${labels.before}.`,
      intake: null,
      compare: { labels, bars: monthBars(first, currRows, prevRows, null, labels), tiles: tiles(dayTotals(currRows), dayTotals(prevRows)) },
    }
  }

  const w = overviewWindow(period, nowIso)
  const labels = w.labels

  // Section: Money in today | today so far vs the same weekday last week
  // Money in today: today so far against the same weekday last week up to the same hour.
  // Earlier hours count whole; the current hour counts only the minutes so far (09:30 → half of last week's 9 am).
  const minuteShare = new Date(nowIso).getUTCMinutes() / 60
  const upTo = (rows) =>
    rows
      .filter((r) => r.hour <= w.hour)
      .map((r) => (r.hour < w.hour ? r : { ...r, grossCents: Math.round(r.grossCents * minuteShare), successes: r.successes * minuteShare, feeCents: Math.round(r.feeCents * minuteShare) }))
  const now = hourTotals(todayHours)
  const then = hourTotals(upTo(beforeHours))
  const intake = { grossCents: now.cents, count: now.count, beforeCents: then.cents, change: pctChange(now.cents, then.cents), beforeLabel: `Last ${WEEKDAY_NAMES[dayOfWeek(w.today)]}`, mix: mixOf(todayRows) }

  // Section: Like-for-like days before
  /**
   * The days before, like for like: today is only part-way through, so the matching last day before counts only up
   * to the same hour (when its hours are given; otherwise the whole day).
   * @param {DailySalesRow[]} rows @param {string} lastDay
   */
  const likeForLike = (rows, lastDay) => {
    if (!prevLastDayHours) return dayTotals(rows)
    const days = dayTotals(rows.filter((r) => r.day !== lastDay))
    const part = hourTotals(upTo(prevLastDayHours))
    return { cents: days.cents + part.cents, count: days.count + part.count, fees: days.fees + part.fees }
  }

  /** @type {CompareBar[]} */
  let bars
  let tileSet
  let how
  if (period === 'day') {
    // Section: Day comparison | each hour today vs the same hour last week
    const t = new Map(todayHours.map((r) => [r.hour, r.grossCents]))
    const b = new Map(beforeHours.map((r) => [r.hour, r.grossCents]))
    const hours = [...new Set([...t.keys(), ...b.keys()])].sort((x, y) => x - y)
    bars = hours.length
      ? Array.from({ length: hours.at(-1) - hours[0] + 1 }, (_, i) => hours[0] + i).map((h) => {
          const future = h > w.hour
          const thisCents = future ? 0 : (t.get(h) ?? 0)
          const beforeCents = b.get(h) ?? 0
          return {
            key: String(h), label: hourName(h), thisCents, beforeCents, future,
            tip: `${hourName(h)}–${hourName(h + 1)}: ${future ? 'still to come' : `today ${formatSGD(thisCents)}`} · ${labels.before.replace(/^Last /, 'last ')} ${formatSGD(beforeCents)}`,
          }
        })
      : []
    tileSet = tiles(now, then)
    how = `How to read this: each hour today next to the same hour ${labels.before.replace(/^Last /, 'last ')}.`
  } else if (period === 'week') {
    // Section: Week comparison | each day this week vs the same day last week
    const t = byDay(currRows)
    const b = byDay(prevFullRows)
    bars = DAY_SHORT.map((label, i) => {
      const day = addDays(w.curr.from, i)
      const beforeDay = addDays(w.prevFull.from, i)
      const future = day > w.today
      const thisCents = future ? 0 : (t.get(day) ?? 0)
      const beforeCents = b.get(beforeDay) ?? 0
      const change = pctChange(thisCents, beforeCents)
      return {
        key: label, label, thisCents, beforeCents, future,
        tip: future
          ? `${label} ${shortDay(day)}: still to come · last ${label} ${formatSGD(beforeCents)}`
          : day === w.today
            ? `${label} ${shortDay(day)}: ${formatSGD(thisCents)} so far · last ${label} ${formatSGD(beforeCents)} (whole day)`
            : `${label} ${shortDay(day)}: ${formatSGD(thisCents)} · last ${label} ${formatSGD(beforeCents)} · ${change.text}`,
      }
    })
    tileSet = tiles(dayTotals(currRows), likeForLike(prevRows, w.prev.to))
    how = 'How to read this: each day this week next to the same day last week.'
  } else {
    // Section: Month comparison | each week of this month vs last month
    bars = monthBars(w.curr.from, currRows, prevFullRows, Number(w.today.slice(8)), labels)
    tileSet = tiles(dayTotals(currRows), likeForLike(prevRows, w.prev.to))
    how = `How to read this: each week of ${labels.this} next to the same days of ${labels.before}.`
  }

  return { period, title: 'Compared with before', how, intake, compare: { labels, bars, tiles: tileSet } }
}

