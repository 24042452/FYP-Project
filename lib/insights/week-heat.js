// Feature: Insights | Sales by hour heat map for a real week, with the colour legend
// Insights > Sales patterns: "Sales by hour" for a real week (live this week: what has not happened yet is "not
// yet"), optionally next to the week before, with a legend that says what each shade means in dollars. Pure.
import { addDays, dayOfWeek, sgtDate, sgtHour } from '../dates.js'
import { shortDay } from '../recon/reconcile.js'
import { hourLabel } from './model.js'
import { pctChange } from './periods.js'

/** @typedef {{dow: number, hour: number, grossCents: number}} HeatRow */

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKS_BACK = 25 // this week and the 25 before it: 26 in the picker

// Section: Helpers | dollar and hour labels, Monday of a week
/** "$186" (whole dollars). @param {number} cents */
const dollars = (cents) => `$${Math.round(cents / 100).toLocaleString('en-SG')}`

/** "12–1 pm", "11 am–12 pm". @param {number} h */
function hourSpan(h) {
  const a = hourLabel(h)
  const b = hourLabel(h + 1)
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`
}

/** The Monday of a date's week. @param {string} date */
const mondayOf = (date) => addDays(date, -dayOfWeek(date))

// Section: Week picker | which week is in the address, and the last 26 weeks to pick from
/**
 * The week in the address: a Monday from 25 weeks back to this week, otherwise this week.
 * @param {unknown} v
 * @param {string} today YYYY-MM-DD (Singapore)
 */
export function parseWeek(v, today) {
  const thisMonday = mondayOf(today)
  // A real date only: 2027-02-29 would roll over to 1 March, so it must come back unchanged.
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || addDays(v, 0) !== v) return thisMonday
  if (dayOfWeek(v) !== 0 || v > thisMonday || v < addDays(thisMonday, -7 * WEEKS_BACK)) return thisMonday
  return v
}

/**
 * The weeks to pick from, newest first.
 * @param {string} today
 * @returns {{monday: string, label: string}[]}
 */
export function weekOptions(today) {
  const thisMonday = mondayOf(today)
  return Array.from({ length: WEEKS_BACK + 1 }, (_, i) => {
    const monday = addDays(thisMonday, -7 * i)
    return { monday, label: i === 0 ? 'This week' : i === 1 ? 'Last week' : `Week of ${shortDay(monday)}` }
  })
}

// Section: Week dates and friendly dollar amounts
/** "30 Nov – 6 Dec", or "23 – 29 Nov" in one month. @param {string} monday */
function weekRange(monday) {
  const sunday = addDays(monday, 6)
  return monday.slice(0, 7) === sunday.slice(0, 7) ? `${Number(monday.slice(8))} – ${shortDay(sunday)}` : `${shortDay(monday)} – ${shortDay(sunday)}`
}

/** A round amount at or above `dollars` ($5 steps under $100, $10 under $500, else $50). @param {number} d */
function friendly(d) {
  const step = d < 100 ? 5 : d < 500 ? 10 : 50
  return Math.max(step, Math.ceil(d / step) * step)
}

/**
 * @param {{
 *   hours: number[], weeks: {monday: string | null, heat: HeatRow[]}[], nowIso: string,
 *   mode?: 'live' | 'month', monthLabel?: string,
 * }} p `weeks[0]` is the week shown; `weeks[1]`, when given, the week before it (compare). In 'month' mode the one
 *   "week" holds a month's averages per weekday and hour.
 */
export function buildWeekHeat({ hours, weeks, nowIso, mode = 'live', monthLabel = '' }) {
  const today = sgtDate(nowIso)
  const nowHour = sgtHour(nowIso)
  const minuteShare = new Date(nowIso).getUTCMinutes() / 60
  const thisMonday = mondayOf(today)
  const allHours = [...new Set([...hours, ...weeks.flatMap((w) => w.heat.filter((h) => h.grossCents > 0).map((h) => h.hour))])].sort((a, b) => a - b)

  // Section: Squares | sales per day and hour, Not yet for hours still to come
  // Cells first (cents and "not yet"); shades once every shown week is known, so they share one scale.
  const raw = weeks.map((w) => {
    const sums = new Map(w.heat.map((h) => [`${h.dow}|${h.hour}`, h.grossCents]))
    return DAYS.flatMap((_, dow) =>
      allHours.map((hour) => {
        const date = w.monday ? addDays(w.monday, dow) : null
        const notYet = mode === 'live' && date !== null && (date > today || (date === today && hour > nowHour))
        return { dow, hour, date, cents: notYet ? 0 : (sums.get(`${dow}|${hour}`) ?? 0), notYet }
      }),
    )
  })

  // Section: Shades | four blues set from the shown weeks' own figures
  // Shades: quartiles of the hours that had sales, rounded to friendly dollar amounts.
  const seen = raw.flat().filter((c) => !c.notYet && c.cents > 0).map((c) => c.cents / 100).sort((a, b) => a - b)
  const at = (p) => seen[Math.floor(p * (seen.length - 1))]
  /** @type {number[]} */
  const bounds = []
  if (seen.length && new Set(seen).size < 4) {
    // Only a few different amounts (a Monday morning): even steps up to the most, so the busiest hour is darkest.
    for (const k of [1, 2, 3]) {
      const b = friendly((seen.at(-1) * k) / 4)
      bounds.push(bounds.length && b <= bounds.at(-1) ? friendly(bounds.at(-1) + 1) : b)
    }
  } else if (seen.length) {
    for (const p of [0.25, 0.5, 0.75]) {
      const b = friendly(at(p))
      bounds.push(bounds.length && b <= bounds.at(-1) ? friendly(bounds.at(-1) + 1) : b)
    }
  }
  const levelOf = (cents) => {
    if (cents <= 0 || !bounds.length) return 0
    const d = cents / 100
    return d <= bounds[0] ? 1 : d <= bounds[1] ? 2 : d <= bounds[2] ? 3 : 4
  }
  // Section: Legend | Sales in an hour, in dollar ranges
  const legend = [{ level: 0, label: 'No sales' }]
  if (bounds.length) {
    legend.push(
      { level: 1, label: `Up to $${bounds[0]}` },
      { level: 2, label: `$${bounds[0]}–$${bounds[1]}` },
      { level: 3, label: `$${bounds[1]}–$${bounds[2]}` },
      { level: 4, label: `$${bounds[2]}+` },
    )
  }

  // Section: Week grids | title and hover text for each square
  const grids = weeks.map((w, i) => {
    const label =
      mode === 'month' ? `Average week in ${monthLabel}` : i === 1 ? 'Week before' : w.monday === thisMonday ? 'This week (so far)' : w.monday === addDays(thisMonday, -7) ? 'Last week' : `Week of ${shortDay(/** @type {string} */ (w.monday))}`
    return {
      monday: w.monday,
      label,
      title: mode === 'month' ? label : `${label}, ${weekRange(/** @type {string} */ (w.monday))}`,
      cells: raw[i].map((c) => {
        const when = c.date ? `${DAYS[c.dow]} ${shortDay(c.date)}` : DAYS[c.dow]
        const figure = c.notYet ? 'not yet' : c.cents > 0 ? `${dollars(c.cents)}${mode === 'month' ? ' on average' : ''}` : 'no sales'
        return { dow: c.dow, hour: c.hour, cents: c.cents, level: levelOf(c.cents), notYet: c.notYet, tip: `${when}, ${hourSpan(c.hour)}: ${figure}` }
      }),
    }
  })

  // Section: Compare with the week before | like-for-like total
  // Compare: this week so far against the week before up to the same day, hour and minute; past weeks whole.
  let compare = null
  if (weeks.length === 2 && mode === 'live') {
    const thisCents = raw[0].reduce((t, c) => t + c.cents, 0)
    const live = weeks[0].monday === thisMonday
    const todayDow = dayOfWeek(today)
    const beforeCents = Math.round(
      raw[1].reduce((t, c) => {
        if (!live || c.dow < todayDow || (c.dow === todayDow && c.hour < nowHour)) return t + c.cents
        return c.dow === todayDow && c.hour === nowHour ? t + c.cents * minuteShare : t
      }, 0),
    )
    const change = pctChange(thisCents, beforeCents)
    compare = {
      thisCents,
      beforeCents,
      change,
      text: live
        ? `${dollars(thisCents)} so far vs ${dollars(beforeCents)} at the same point last week (${change.text})`
        : `${dollars(thisCents)} vs ${dollars(beforeCents)} the week before (${change.text})`,
    }
  }

  return { hours: allHours, grids, legend, compare, mode, anyNotYet: raw.flat().some((c) => c.notYet) }
}
