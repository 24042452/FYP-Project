// Feature: Promotions | promotion statuses, outlet choices, results maths and wording
// Promotions: status, outlet choices, results maths and wording. Pure (no database, no React).
// Dates are Singapore business dates, 'YYYY-MM-DD'. Money is integer cents.
import { addDays } from '../dates.js'
import { CHANNEL_LABELS } from '../channels.js'
import { canRespond } from '../disputes/rules.js'
import { formatDay } from '../transactions/format.js'
import { promotionByKey, outletSuits } from './catalogue.js'

// One source for the payment type <-> outlet rule (the catalogue owns it; the generator imports it from there).
export { outletSuits }

/**
 * @typedef {import('../channels.js').Channel} Channel
 * @typedef {{ id: string, key: string, channel: Channel, startsOn: string, endsOn: string, stoppedOn: string | null,
 *   outletIds?: string[], outletNames?: string[] }} Run
 * @typedef {{ id: string, name: string, online?: boolean }} Outlet
 * @typedef {{ role: string, readOnly?: boolean, tier?: string, outletId?: string | null }} Access
 */

const MINUS = '−'
export const TOO_SHORT = 'Too short to compare'
/** A promotion needs at least this many days to be compared with the weeks before. */
export const MIN_DAYS = 7

/** "NETS QR", "Cards", "eNETS" (without the "(online)" tag, for use in sentences). @param {Channel} channel */
const channelName = (channel) => CHANNEL_LABELS[channel].replace(' (online)', '')

/** Whole days from a to b (both 'YYYY-MM-DD'). */
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

// Section: Promotion status | scheduled, running or finished
/**
 * A stopped run is finished at once (even if stopped today); otherwise it is scheduled until it starts,
 * running up to and including its end date, and finished after that.
 * @param {{startsOn: string, endsOn: string, stoppedOn?: string | null}} run
 * @param {string} today
 * @returns {'scheduled' | 'running' | 'finished'}
 */
export function runStatus(run, today) {
  if (run.stoppedOn) return 'finished'
  if (run.startsOn > today) return 'scheduled'
  if (today <= run.endsOn) return 'running'
  return 'finished'
}

// Section: Status pill wording | Starts tomorrow, Running, Stopped, Ended
/**
 * @param {Run} run
 * @param {string} today
 * @returns {{tone: 'info' | 'mute', icon: 'clock' | 'tick' | 'stop', text: string}}
 */
export function runPill(run, today) {
  if (run.stoppedOn) return { tone: 'mute', icon: 'stop', text: `Stopped ${formatDay(run.stoppedOn)}` }
  const status = runStatus(run, today)
  if (status === 'scheduled') {
    const text = run.startsOn === addDays(today, 1) ? 'Starts tomorrow' : `Starts ${formatDay(run.startsOn)}`
    return { tone: 'info', icon: 'clock', text }
  }
  if (status === 'running') return { tone: 'info', icon: 'clock', text: `Running · ends ${formatDay(run.endsOn)}` }
  return { tone: 'mute', icon: 'tick', text: `Ended ${formatDay(run.endsOn)}` }
}

// Section: 4-week bar | which week the run is in
/**
 * Which of the 4 weeks the run is in (1 to 4; 1 before it starts).
 * @param {{startsOn: string}} run
 * @param {string} today
 * @returns {1 | 2 | 3 | 4}
 */
export function weekOf(run, today) {
  const week = Math.floor(daysBetween(run.startsOn, today) / 7) + 1
  return /** @type {1 | 2 | 3 | 4} */ (Math.min(4, Math.max(1, week)))
}

/** Outlets this person may act on: an outlet manager only has their own. */
function scoped(outlets, access) {
  return access.role === 'outlet_manager' ? outlets.filter((o) => o.id === access.outletId) : outlets
}

/** Runs that occupy their payment type: scheduled or running (not finished). */
function busyRunsFor(channel, runs, today) {
  return runs.filter((r) => r.channel === channel && runStatus(r, today) !== 'finished')
}

// Section: Which outlets? choices | Online only, Already running
/**
 * One row per outlet for the Take up panel.
 * @param {{ promotion: {key: string, channel: Channel}, outlets: Outlet[], runs: Run[], today: string, access: Access }} p
 * @returns {{id: string, name: string, can: boolean, ticked: boolean, reason: string | null}[]}
 */
export function outletChoices({ promotion, outlets, runs, today, access }) {
  const busyRuns = busyRunsFor(promotion.channel, runs, today)
  return scoped(outlets, access).map((o) => {
    let reason = null
    if (!outletSuits(promotion.channel, o)) {
      reason = o.online ? 'Online only' : 'Not an online outlet'
    } else {
      const run = busyRuns.find((r) => (r.outletIds || []).includes(o.id))
      if (run) {
        const name = promotionByKey(run.key)?.name ?? 'a promotion'
        reason = `Already running "${name}" (${channelName(promotion.channel)}) until ${formatDay(run.endsOn)}`
      }
    }
    return { id: o.id, name: o.name, can: reason === null, ticked: reason === null, reason }
  })
}

// Section: Take up button or grey note on each card
/**
 * Whether the Take up button shows for a promotion card, and the grey note under it.
 * @param {{ promotion: {key: string, channel: Channel}, outlets: Outlet[], runs: Run[], today: string, access: Access }} p
 * @returns {{can: boolean, note: string | null}}
 */
export function startable({ promotion, outlets, runs, today, access }) {
  const choices = outletChoices({ promotion, outlets, runs, today, access })
  const mine = scoped(outlets, access)
  const suitable = mine.filter((o) => outletSuits(promotion.channel, o))
  if (suitable.length === 0) return { can: false, note: 'Not offered for your payment types' }
  const free = choices.filter((c) => c.can)
  const name = channelName(promotion.channel)
  if (free.length === 0) {
    const ends = busyRunsFor(promotion.channel, runs, today)
      .filter((r) => (r.outletIds || []).some((id) => suitable.some((o) => o.id === id)))
      .map((r) => r.endsOn)
      .sort()
    return { can: false, note: `${name} already has a promotion running until ${formatDay(ends[0])}` }
  }
  const freeIds = new Set(free.map((c) => c.id))
  const busyOutlets = suitable.filter((o) => !freeIds.has(o.id))
  if (busyOutlets.length === 0) return { can: canRespond(access), note: null }
  // Some outlets are busy, some free (only an owner gets here: an outlet manager has one outlet). Name them.
  const busyParts = busyRunsFor(promotion.channel, runs, today)
    .map((r) => ({ r, names: busyOutlets.filter((o) => (r.outletIds || []).includes(o.id)).map((o) => o.name) }))
    .filter((x) => x.names.length > 0)
    .sort((a, b) => a.r.startsOn.localeCompare(b.r.startsOn))
    .map(({ r, names }) => {
      const at = listText(names)
      if (r.key !== promotion.key) return `Another ${name} promotion is on at ${at} until ${formatDay(r.endsOn)}.`
      return runStatus(r, today) === 'scheduled' ? `Starts ${formatDay(r.startsOn)} at ${at}.` : `Running at ${at} until ${formatDay(r.endsOn)}.`
    })
  const can = canRespond(access)
  const note = can ? `${busyParts.join(' ')} You can start it at ${listText(free.map((c) => c.name))}.` : busyParts.join(' ')
  return { can, note }
}

// Section: Outlet name lists | A, B and C
/** Hyphen to non-breaking hyphen (U+2011), for display only, so "#B1-30" never breaks across lines. @param {string} name */
const keepWhole = (name) => name.replace(/-/g, '‑')

/**
 * "A", "A and B", "A, B and C" (outlet names in a card note; hyphens made non-breaking for display).
 * @param {string[]} names
 */
export function listText(names) {
  const n = names.map(keepWhole)
  if (n.length <= 1) return n.join('')
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`
}

// Section: Dates and Start button wording | 4 weeks from tomorrow
/**
 * Every promotion runs 4 weeks from tomorrow.
 * @param {string} today
 * @returns {{startsOn: string, endsOn: string}}
 */
export function datesFor(today) {
  const startsOn = addDays(today, 1)
  return { startsOn, endsOn: addDays(startsOn, 27) }
}

/**
 * Label of the panel's main button. Pass null when the outlet picker is hidden (one outlet, or an outlet manager).
 * @param {number | null | undefined} n number of ticked outlets
 */
export function startLabel(n) {
  if (n === null || n === undefined) return 'Start promotion'
  return n === 1 ? 'Start at 1 outlet' : `Start at ${n} outlets`
}

// Section: Results maths | promotion days against the 4 weeks before
/** @param {{cents: number}[]} days */
const average = (days) => (days.length ? Math.round(days.reduce((s, d) => s + d.cents, 0) / days.length) : 0)

/**
 * Average sales per promotion day against the same weekdays in the 4 weeks before.
 * @param {{ promoDays: {day: string, cents: number}[], baseDays: {day: string, cents: number}[], ranDays: number }} p
 * @returns {{avgCents: number, changePct: number | null, label: string, tone: 'ok' | 'mute' | 'bad'}}
 */
export function compareResults({ promoDays, baseDays, ranDays }) {
  const avgCents = average(promoDays)
  const baseAvgCents = average(baseDays)
  if (ranDays < MIN_DAYS || promoDays.length === 0 || !(baseAvgCents > 0)) {
    return { avgCents, baseAvgCents, changePct: null, label: TOO_SHORT, tone: 'mute' }
  }
  const changePct = Math.round(((avgCents - baseAvgCents) / baseAvgCents) * 100)
  if (Math.abs(changePct) <= 2) return { avgCents, baseAvgCents, changePct, label: 'About the same', tone: 'mute' }
  if (changePct > 0) return { avgCents, baseAvgCents, changePct, label: `+${changePct}%`, tone: 'ok' }
  return { avgCents, baseAvgCents, changePct, label: `${MINUS}${Math.abs(changePct)}%`, tone: 'bad' }
}

// Section: Top sentence | how many are running and how the last one did
/**
 * The answer sentence at the top of the page. `text` contains "{figure}", which the page shows in blue.
 * Scheduled promotions (taken up, not started yet) are counted apart from running ones.
 * @param {{ running: number, scheduled?: number, startsWhen?: string,
 *   last: {shortName: string, changePct: number | null, measured?: string} | null }} p
 *   `startsWhen` = when the scheduled ones start ("tomorrow", "on Wed 2 Dec", "soon");
 *   `last.measured` = what its result measured ("in NETS QR sales on Tuesdays").
 * @returns {{text: string, figure: string}}
 */
export function pageSentence({ running, scheduled = 0, startsWhen = 'tomorrow', last }) {
  const runText = `${running} ${running === 1 ? 'promotion is' : 'promotions are'} running`
  let lead
  if (running > 0 && scheduled > 0) lead = `${runText} and ${scheduled} ${scheduled === 1 ? 'starts' : 'start'} ${startsWhen}.`
  else if (running > 0) lead = `${runText}.`
  else if (scheduled > 0) lead = `${scheduled} ${scheduled === 1 ? 'promotion starts' : 'promotions start'} ${startsWhen}.`
  else lead = 'No promotions running.'
  if (!last) {
    return running + scheduled > 0
      ? { text: lead, figure: '' }
      : { text: `${lead} Take one up and NETS shows it to your customers when they pay.`, figure: '' }
  }
  const measured = last.measured ? ` ${last.measured}` : ''
  let result
  if (last.changePct === null) result = 'ran too short to compare.'
  else if (Math.abs(last.changePct) <= 2) result = `did about the same as before${measured}.`
  else if (last.changePct > 0) result = `brought in about ${last.changePct}% more${measured}.`
  else result = `was lower than before${measured}.`
  return { text: `${lead} Your last one, {figure}, ${result}`, figure: last.shortName }
}

// Section: Permission checks | who may take up, view-only note, which outlets
/** Taking up and stopping use the respond rule (owner or outlet manager, not read-only). */
export { canRespond as canTakeUp }

/**
 * The note for people who can look but not start promotions (or take up offers), or null if they can.
 * @param {Access} access
 * @param {string} [doing] what they cannot do: "start promotions" (default) or "take up offers"
 * @returns {string | null}
 */
export function viewOnlyNote(access, doing = 'start promotions') {
  if (canRespond(access)) return null
  const who = access.tier === 'hq' || access.role === 'hq_owner' ? 'The franchisee does that.' : 'The owner or outlet manager does that.'
  return `You can look but not ${doing}. ${who}`
}

/**
 * Which outlets an action applies to. An outlet manager always gets their own outlet (naming another is refused);
 * anyone else gets the ids asked for, de-duplicated, or the only outlet of a one-outlet business when none are
 * asked for. Every id must be one of `outlets` (the merchant's own).
 * @param {{outletId?: string | null}} access
 * @param {{id: string}[]} outlets the merchant's outlets
 * @param {string[]} asked outlet ids from the form
 * @returns {{ok: true, outletIds: string[]} | {ok: false, reason: 'bad_outlet' | 'none'}}
 */
export function pickOutlets(access, outlets, asked) {
  const ids = [...new Set(asked)]
  if (access.outletId) {
    if (ids.some((id) => id !== access.outletId)) return { ok: false, reason: 'bad_outlet' }
    return { ok: true, outletIds: [access.outletId] }
  }
  const picked = ids.length === 0 && outlets.length === 1 ? [outlets[0].id] : ids
  if (picked.length === 0) return { ok: false, reason: 'none' }
  if (picked.some((id) => !outlets.some((o) => o.id === id))) return { ok: false, reason: 'bad_outlet' }
  return { ok: true, outletIds: picked }
}
