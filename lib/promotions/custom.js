// Feature: Promotions | checks and results for promotions the merchant builds (Your own)
// Promotions a merchant builds themself ("Create your own"): checking a sample checkout against one, checking
// the form, and wording. Pure (no database, no React). Amounts are integer cents.

// Section: Days, discount types and statuses
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const DISCOUNT_TYPES = /** @type {const} */ (['percent', 'fixed', 'free_item'])
export const STATUSES = /** @type {const} */ (['active', 'paused', 'draft'])
/** The comparison spend a new promotion starts with, until real redemptions come in. */
export const DEFAULT_TYPICAL_SPEND_CENTS = 1380
const MAX_CENTS = 10_000_000

/**
 * @typedef {{
 *   status: 'active' | 'paused' | 'draft',
 *   discountType: 'percent' | 'fixed' | 'free_item',
 *   value: number,
 *   minSpendCents: number,
 *   days: number[],
 *   startTime: string,
 *   endTime: string,
 * }} PromotionRule
 */

// Section: Try a checkout | is the basket eligible and how much is off
/**
 * Check a merchant promotion against a sample checkout.
 * Weekdays are numbered Monday=0 through Sunday=6; endTime is exclusive.
 * @param {PromotionRule} rule
 * @param {number} subtotalCents
 * @param {{dayOfWeek: number, time: string}} checkout
 * @returns {{eligible: boolean, reason: string | null, discountCents: number, customerPaysCents: number}}
 */
export function applyPromotion(rule, subtotalCents, { dayOfWeek, time }) {
  const result = (eligible, reason = null, discountCents = 0) => ({
    eligible,
    reason,
    discountCents,
    customerPaysCents: Math.max(0, subtotalCents - discountCents),
  })

  if (!Number.isSafeInteger(subtotalCents) || subtotalCents < 0) {
    return result(false, 'Enter a valid basket amount.')
  }
  if (rule.status !== 'active') return result(false, 'This promotion is not active.')
  if (subtotalCents < rule.minSpendCents) return result(false, 'The basket has not reached the minimum spend.')
  if (rule.days.length > 0 && !rule.days.includes(dayOfWeek)) return result(false, 'This promotion is not available on this day.')
  if (time < rule.startTime || time >= rule.endTime) return result(false, 'This promotion is not available at this time.')

  // Section: Discount maths | percent off, money off or free item
  let discountCents
  if (rule.discountType === 'percent') {
    if (!Number.isFinite(rule.value) || rule.value <= 0 || rule.value > 100) {
      return result(false, 'This promotion has an invalid discount.')
    }
    discountCents = Math.round((subtotalCents * rule.value) / 100)
  } else if (rule.discountType === 'fixed' || rule.discountType === 'free_item') {
    if (!Number.isSafeInteger(rule.value) || rule.value <= 0) {
      return result(false, 'This promotion has an invalid discount.')
    }
    discountCents = rule.value
  } else {
    return result(false, 'This promotion has an unsupported discount.')
  }

  discountCents = Math.min(subtotalCents, discountCents)
  return result(true, null, discountCents)
}

// Section: Money fields | turn "12.50" into cents
/**
 * A money field ("12.50") in cents, or null. Up to 7 digits and 2 decimals.
 * @param {unknown} value
 * @param {{allowZero?: boolean}} [opts]
 */
export function moneyInputToCents(value, { allowZero = false } = {}) {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value.trim())) return null
  const cents = Math.round(Number(value.trim()) * 100)
  return Number.isSafeInteger(cents) && (allowZero ? cents >= 0 : cents > 0) ? cents : null
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * The code a promotion uses: the one typed, else made from the name (letters and numbers, up to 10).
 * @param {string} code
 * @param {string} title
 */
export function promotionCode(code, title) {
  return (code.trim() || title.replace(/[^A-Z0-9]/gi, '').slice(0, 10)).toUpperCase()
}

// Section: Check the Create a promotion form
/**
 * Check the "Create a promotion" form (sent as strings). The same checks run in the browser and on the server.
 * @param {{title?: unknown, code?: unknown, discountType?: unknown, discountValue?: unknown, minimumSpend?: unknown,
 *   days?: unknown, startTime?: unknown, endTime?: unknown, status?: unknown}} input
 * @returns {{ok: true, value: {title: string, code: string, discountType: 'percent'|'fixed'|'free_item', value: number,
 *   minSpendCents: number, days: number[], startTime: string, endTime: string, status: 'active'|'draft'}} | {ok: false, error: string}}
 */
export function validateCustomPromotion(input) {
  const str = (v) => (typeof v === 'string' ? v : '')
  const title = str(input.title).trim()
  if (title.length < 3 || title.length > 60) return { ok: false, error: 'Give the promotion a name between 3 and 60 characters.' }
  const code = promotionCode(str(input.code), title)
  if (!/^[A-Z0-9_-]{3,16}$/.test(code)) return { ok: false, error: 'Use a code with 3 to 16 letters, numbers, dashes or underscores.' }
  const discountType = str(input.discountType)
  if (!(/** @type {readonly string[]} */ (DISCOUNT_TYPES)).includes(discountType)) return { ok: false, error: 'Choose what the offer gives.' }
  let value
  if (discountType === 'percent') {
    const raw = str(input.discountValue).trim()
    value = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN
    if (!(value >= 1 && value <= 100)) return { ok: false, error: 'Enter a percentage from 1 to 100.' }
  } else {
    value = moneyInputToCents(input.discountValue)
    if (value === null || value > MAX_CENTS) return { ok: false, error: 'Enter a discount amount greater than $0.' }
  }
  const minSpendCents = moneyInputToCents(input.minimumSpend, { allowZero: true })
  if (minSpendCents === null || minSpendCents > MAX_CENTS) return { ok: false, error: 'Enter a valid minimum spend.' }
  const days = Array.isArray(input.days) ? [...new Set(input.days.map(Number))].sort((a, b) => a - b) : []
  if (days.length === 0) return { ok: false, error: 'Choose at least one day.' }
  if (!days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return { ok: false, error: 'Choose at least one day.' }
  const startTime = str(input.startTime)
  const endTime = str(input.endTime)
  if (!TIME.test(startTime) || !TIME.test(endTime)) return { ok: false, error: 'Enter a start and end time.' }
  if (startTime >= endTime) return { ok: false, error: 'The end time must be after the start time.' }
  const status = input.status === 'draft' ? 'draft' : 'active'
  return {
    ok: true,
    value: { title, code, discountType: /** @type {any} */ (discountType), value, minSpendCents, days, startTime, endTime, status },
  }
}

// Section: Wording | offer text, days and times, WhatsApp share link
/** "10% off", "$5.00 off", "Free item worth $4.50". @param {{discountType: string, value: number}} p @param {(c: number) => string} money */
export function ruleText(p, money) {
  if (p.discountType === 'percent') return `${p.value}% off`
  if (p.discountType === 'free_item') return `Free item worth ${money(p.value)}`
  return `${money(p.value)} off`
}

/** "Weekdays · 14:00–17:00". @param {{days: number[], startTime: string, endTime: string}} p */
export function scheduleText(p) {
  const days =
    p.days.length === 7
      ? 'Every day'
      : p.days.length === 5 && p.days.every((day, i) => day === i)
        ? 'Weekdays'
        : p.days.map((day) => WEEKDAYS[day].slice(0, 3)).join(', ')
  return `${days} · ${p.startTime}–${p.endTime}`
}

/** A WhatsApp share link for a promotion code. @param {string} code */
export function whatsAppShareUrl(code) {
  return `https://wa.me/?text=${encodeURIComponent(`Try ${code} at checkout. Ask staff for offer details.`)}`
}

// Section: Who can change a promotion | owners any, outlet managers their own outlet
/**
 * Whether this person may change this promotion: owners any, outlet managers only one at their own outlet.
 * (Who may act at all is canTakeUp in rules.js.)
 * @param {{role: string, outletId?: string | null}} access
 * @param {{outletId: string | null}} promotion
 */
export function canChangeCustom(access, promotion) {
  if (access.role !== 'outlet_manager') return true
  return promotion.outletId !== null && promotion.outletId === access.outletId
}

// Section: Sample promotions | the 3 every demo business starts with
/** The 3 sample promotions every demo business starts with (Samuel's examples, with sample results). */
export const SAMPLE_CUSTOM_PROMOTIONS = [
  {
    title: 'Afternoon customer boost', code: 'AFTERNOON10', discountType: 'percent', value: 10, minSpendCents: 0,
    days: [0, 1, 2, 3, 4], startTime: '14:00', endTime: '17:00', status: 'active',
    redemptions: 86, salesCents: 189400, estimatedExtraCents: 51600, typicalSpendCents: 1602,
  },
  {
    title: 'Spend $30, save $5', code: 'SAVE5', discountType: 'fixed', value: 500, minSpendCents: 3000,
    days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '23:59', status: 'active',
    redemptions: 42, salesCents: 168000, estimatedExtraCents: 48300, typicalSpendCents: 2850,
  },
  {
    title: 'Free add-on with code', code: 'ADDON', discountType: 'free_item', value: 450, minSpendCents: 1500,
    days: [4, 5, 6], startTime: '11:00', endTime: '20:00', status: 'paused',
    redemptions: 19, salesCents: 52250, estimatedExtraCents: 13300, typicalSpendCents: 2050,
  },
]
