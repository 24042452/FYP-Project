// Feature: Insights | database: the figures Insights needs
import { query } from '../db.js'
import { utcBounds } from './sales.js'

// Insights v2 figures. Every query is filtered by the session merchant (and by outlet when one is given).
// Days are Singapore calendar days, `from`..`to` inclusive. Same money rules as Home and Sales & payments:
// gross = successful payments; refunded payments are not attempts.

const SGT = "CONVERT_TZ(t.created_at, '+00:00', '+08:00')"
/** @param {string | null | undefined} outletId */
const outletClause = (outletId) => (outletId ? ' AND t.outlet_id = ?' : '')
/** @param {string | null | undefined} outletId */
const outletParams = (outletId) => (outletId ? [outletId] : [])
const n = (v) => Number(v ?? 0)

// Section: Payments tab figures | sales, fees and failed payments by payment type
/**
 * Per payment type: attempts (all but refunded), successful payments, gross, NETS fees and failed payments.
 * @param {string} merchantId @param {string} from @param {string} to @param {string | null} [outletId]
 * @returns {Promise<{channel: string, attempts: number, successes: number, grossCents: number, feeCents: number, failed: number}[]>}
 */
export async function getChannelStats(merchantId, from, to, outletId = null) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT t.channel,
            SUM(t.status <> 'refunded') AS attempts,
            SUM(t.status = 'success') AS successes,
            COALESCE(SUM(CASE WHEN t.status = 'success' THEN t.amount_cents ELSE 0 END), 0) AS grossCents,
            COALESCE(SUM(CASE WHEN t.status = 'success' THEN t.fee_cents ELSE 0 END), 0) AS feeCents,
            SUM(t.status = 'failed') AS failed
       FROM transactions t
      WHERE t.merchant_id = ? AND t.created_at >= ? AND t.created_at < ?${outletClause(outletId)}
      GROUP BY t.channel
      ORDER BY t.channel`,
    [merchantId, start, end, ...outletParams(outletId)],
  )
  return rows.map((r) => ({
    channel: r.channel,
    attempts: n(r.attempts),
    successes: n(r.successes),
    grossCents: n(r.grossCents),
    feeCents: n(r.feeCents),
    failed: n(r.failed),
  }))
}

// Section: Sales by hour | one day's money in, hour by hour
/**
 * Gross, successful payments and NETS fees per Singapore hour of one day (hours with no sales are left out).
 * @param {string} merchantId @param {string} day YYYY-MM-DD (Singapore) @param {string | null} [outletId]
 * @returns {Promise<{hour: number, grossCents: number, successes: number, feeCents: number}[]>}
 */
export async function getHourlyStats(merchantId, day, outletId = null) {
  const [start, end] = utcBounds(day, day)
  const rows = await query(
    `SELECT HOUR(${SGT}) AS hour, SUM(t.amount_cents) AS grossCents, COUNT(*) AS successes, SUM(t.fee_cents) AS feeCents
       FROM transactions t
      WHERE t.merchant_id = ? AND t.status = 'success' AND t.created_at >= ? AND t.created_at < ?${outletClause(outletId)}
      GROUP BY hour
      ORDER BY hour`,
    [merchantId, start, end, ...outletParams(outletId)],
  )
  return rows.map((r) => ({ hour: n(r.hour), grossCents: n(r.grossCents), successes: n(r.successes), feeCents: n(r.feeCents) }))
}

// Section: Why payments failed | failure codes, most first
/**
 * Failure codes of failed payments, most first.
 * @param {string} merchantId @param {string} from @param {string} to @param {string | null} [outletId]
 * @returns {Promise<{code: string, count: number}[]>}
 */
export async function getFailureReasons(merchantId, from, to, outletId = null) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT t.failure_code AS code, COUNT(*) AS count
       FROM transactions t
      WHERE t.merchant_id = ? AND t.status = 'failed' AND t.failure_code IS NOT NULL
        AND t.created_at >= ? AND t.created_at < ?${outletClause(outletId)}
      GROUP BY t.failure_code
      ORDER BY count DESC, code`,
    [merchantId, start, end, ...outletParams(outletId)],
  )
  return rows.map((r) => ({ code: r.code, count: n(r.count) }))
}

// Section: Refunds in the period
/**
 * Refunds made in the days (by refund time); with an outlet, refunds of that outlet's payments.
 * @param {string} merchantId @param {string} from @param {string} to @param {string | null} [outletId]
 * @returns {Promise<{count: number, cents: number}>}
 */
export async function getRefundTotals(merchantId, from, to, outletId = null) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT COUNT(*) AS count, COALESCE(SUM(r.amount_cents), 0) AS cents
       FROM refunds r
       JOIN transactions t ON t.transaction_id = r.transaction_id AND t.merchant_id = r.merchant_id
      WHERE r.merchant_id = ? AND r.refunded_at >= ? AND r.refunded_at < ?${outletClause(outletId)}`,
    [merchantId, start, end, ...outletParams(outletId)],
  )
  return { count: n(rows[0]?.count), cents: n(rows[0]?.cents) }
}

// Section: Outlets tab figures | outlet totals, by week, by payment type and by weekday
/**
 * Every outlet of the merchant with its gross, successful payments, attempts and failed payments (0 when none).
 * @param {string} merchantId @param {string} from @param {string} to
 * @returns {Promise<{id: string, name: string, grossCents: number, successes: number, attempts: number, failed: number}[]>}
 */
export async function getOutletStats(merchantId, from, to) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT o.outlet_id AS id, o.name,
            COALESCE(SUM(CASE WHEN t.status = 'success' THEN t.amount_cents ELSE 0 END), 0) AS grossCents,
            COALESCE(SUM(t.status = 'success'), 0) AS successes,
            COALESCE(SUM(t.status <> 'refunded'), 0) AS attempts,
            COALESCE(SUM(t.status = 'failed'), 0) AS failed
       FROM outlets o
       LEFT JOIN transactions t
         ON t.outlet_id = o.outlet_id AND t.merchant_id = o.merchant_id AND t.created_at >= ? AND t.created_at < ?
      WHERE o.merchant_id = ?
      GROUP BY o.outlet_id, o.name
      ORDER BY o.name, o.outlet_id`,
    [start, end, merchantId],
  )
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    grossCents: n(r.grossCents),
    successes: n(r.successes),
    attempts: n(r.attempts),
    failed: n(r.failed),
  }))
}

/**
 * Gross per outlet and week (weeks start on Monday, Singapore days).
 * @param {string} merchantId @param {string} from @param {string} to
 * @returns {Promise<{outletId: string, weekStart: string, grossCents: number}[]>}
 */
export async function getOutletWeekly(merchantId, from, to) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT t.outlet_id AS outletId,
            DATE_FORMAT(DATE_SUB(DATE(${SGT}), INTERVAL WEEKDAY(${SGT}) DAY), '%Y-%m-%d') AS weekStart,
            SUM(t.amount_cents) AS grossCents
       FROM transactions t
      WHERE t.merchant_id = ? AND t.status = 'success' AND t.outlet_id IS NOT NULL
        AND t.created_at >= ? AND t.created_at < ?
      GROUP BY outletId, weekStart
      ORDER BY weekStart, outletId`,
    [merchantId, start, end],
  )
  return rows.map((r) => ({ outletId: r.outletId, weekStart: r.weekStart, grossCents: n(r.grossCents) }))
}

/**
 * Gross per outlet and payment type.
 * @param {string} merchantId @param {string} from @param {string} to
 * @returns {Promise<{outletId: string, channel: string, grossCents: number}[]>}
 */
export async function getOutletChannels(merchantId, from, to) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT t.outlet_id AS outletId, t.channel, SUM(t.amount_cents) AS grossCents
       FROM transactions t
      WHERE t.merchant_id = ? AND t.status = 'success' AND t.outlet_id IS NOT NULL
        AND t.created_at >= ? AND t.created_at < ?
      GROUP BY outletId, t.channel
      ORDER BY outletId, t.channel`,
    [merchantId, start, end],
  )
  return rows.map((r) => ({ outletId: r.outletId, channel: r.channel, grossCents: n(r.grossCents) }))
}

/**
 * Gross per outlet and Singapore weekday (0 = Monday).
 * @param {string} merchantId @param {string} from @param {string} to
 * @returns {Promise<{outletId: string, dow: number, grossCents: number}[]>}
 */
export async function getOutletWeekdays(merchantId, from, to) {
  const [start, end] = utcBounds(from, to)
  const rows = await query(
    `SELECT t.outlet_id AS outletId, WEEKDAY(${SGT}) AS dow, SUM(t.amount_cents) AS grossCents
       FROM transactions t
      WHERE t.merchant_id = ? AND t.status = 'success' AND t.outlet_id IS NOT NULL
        AND t.created_at >= ? AND t.created_at < ?
      GROUP BY outletId, dow
      ORDER BY outletId, dow`,
    [merchantId, start, end],
  )
  return rows.map((r) => ({ outletId: r.outletId, dow: n(r.dow), grossCents: n(r.grossCents) }))
}
