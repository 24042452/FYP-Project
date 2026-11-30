// Feature: Promotions | database: promotions the merchant builds themself
import { randomUUID } from 'node:crypto'
import { query, withTransaction } from '../db.js'
import { isUuid } from '../transactions/params.js'
import { DEFAULT_TYPICAL_SPEND_CENTS, applyPromotion } from '../promotions/custom.js'

// Promotions a merchant builds themself ("Create your own" on the Promotions page). Every query is filtered by
// the caller's merchant id; outlet managers pass `outletId` and only see promotions at their outlet or at all
// outlets. Results (redemptions, sales) are sample figures plus redemptions simulated from the page.

/**
 * @typedef {{ id: string, title: string, code: string, discountType: 'percent'|'fixed'|'free_item', value: number,
 *   minSpendCents: number, days: number[], startTime: string, endTime: string, outletId: string | null,
 *   status: 'active'|'paused'|'draft', redemptions: number, salesCents: number, estimatedExtraCents: number,
 *   averageSpendCents: number, typicalSpendCents: number, sample: boolean }} CustomPromotion
 */

// Section: Columns read for each promotion
const COLUMNS = `custom_promotion_id AS id, title, code, discount_type AS discountType, discount_value AS value,
  min_spend_cents AS minSpendCents, days, start_time AS startTime, end_time AS endTime, outlet_id AS outletId,
  status, redemptions, sales_cents AS salesCents, estimated_extra_cents AS estimatedExtraCents,
  typical_spend_cents AS typicalSpendCents, is_sample AS sample`

/** @returns {CustomPromotion} */
function toPromotion(r) {
  const redemptions = Number(r.redemptions)
  const salesCents = Number(r.salesCents)
  return {
    ...r,
    value: Number(r.value),
    minSpendCents: Number(r.minSpendCents),
    days: String(r.days).split(',').filter(Boolean).map(Number),
    redemptions,
    salesCents,
    estimatedExtraCents: Number(r.estimatedExtraCents),
    typicalSpendCents: Number(r.typicalSpendCents),
    averageSpendCents: redemptions > 0 ? Math.round(salesCents / redemptions) : 0,
    sample: Boolean(r.sample),
  }
}

// Section: Read your own promotions | Your promotions list
/**
 * This merchant's own promotions, newest first. With `outletId` (an outlet manager), only those at that outlet
 * or at all outlets.
 * @param {string} merchantId
 * @param {{outletId?: string | null}} [opts]
 * @returns {Promise<CustomPromotion[]>}
 */
export async function listCustomPromotions(merchantId, { outletId = null } = {}) {
  const rows = await query(
    `SELECT ${COLUMNS} FROM custom_promotions
      WHERE merchant_id = ?${outletId ? ' AND (outlet_id IS NULL OR outlet_id = ?)' : ''}
      ORDER BY created_at DESC, custom_promotion_id`,
    outletId ? [merchantId, outletId] : [merchantId],
  )
  return rows.map(toPromotion)
}

// Section: Create a promotion | Start promotion or Save as draft
/**
 * Save a new promotion (already checked by validateCustomPromotion).
 * @param {string} merchantId
 * @param {{title: string, code: string, discountType: string, value: number, minSpendCents: number, days: number[],
 *   startTime: string, endTime: string, status: string, outletId: string | null}} p
 * @param {{userId: string}} who
 * @returns {Promise<{ok: true, id: string} | {ok: false, reason: 'bad_outlet' | 'code_taken'}>}
 */
export async function createCustomPromotion(merchantId, p, { userId }) {
  if (p.outletId !== null && !isUuid(p.outletId)) return { ok: false, reason: 'bad_outlet' }
  return withTransaction(async (exec) => {
    // Lock the merchant's row so two quick requests with the same code wait for each other.
    const m = await exec('SELECT merchant_id FROM merchants WHERE merchant_id = ? FOR UPDATE', [merchantId])
    if (m.length === 0) return { ok: false, reason: 'bad_outlet' }
    if (p.outletId) {
      const o = await exec('SELECT outlet_id FROM outlets WHERE merchant_id = ? AND outlet_id = ?', [merchantId, p.outletId])
      if (o.length === 0) return { ok: false, reason: 'bad_outlet' }
    }
    // Section: Check the share code is not taken
    const taken = await exec('SELECT 1 FROM custom_promotions WHERE merchant_id = ? AND code = ?', [merchantId, p.code])
    if (taken.length > 0) return { ok: false, reason: 'code_taken' }
    const id = randomUUID()
    await exec(
      `INSERT INTO custom_promotions (custom_promotion_id, merchant_id, title, code, discount_type, discount_value,
         min_spend_cents, days, start_time, end_time, outlet_id, status, typical_spend_cents, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
      [id, merchantId, p.title, p.code, p.discountType, p.value, p.minSpendCents, p.days.join(','), p.startTime, p.endTime,
        p.outletId, p.status, DEFAULT_TYPICAL_SPEND_CENTS, userId],
    )
    return { ok: true, id }
  })
}

// Section: Read one promotion
/**
 * One promotion of this merchant, or null.
 * @param {string} merchantId
 * @param {string} id
 */
export async function getCustomPromotion(merchantId, id) {
  if (!isUuid(id)) return null
  const rows = await query(`SELECT ${COLUMNS} FROM custom_promotions WHERE merchant_id = ? AND custom_promotion_id = ?`, [merchantId, id])
  return rows[0] ? toPromotion(rows[0]) : null
}

// Section: Pause or Activate
/**
 * Pause an active promotion, or switch on a paused or draft one.
 * @param {string} merchantId
 * @param {string} id
 * @returns {Promise<{ok: true, status: 'active'|'paused'} | {ok: false, reason: 'not_found'}>}
 */
export async function toggleCustomPromotion(merchantId, id) {
  if (!isUuid(id)) return { ok: false, reason: 'not_found' }
  return withTransaction(async (exec) => {
    const rows = await exec('SELECT status FROM custom_promotions WHERE merchant_id = ? AND custom_promotion_id = ? FOR UPDATE', [merchantId, id])
    if (rows.length === 0) return { ok: false, reason: 'not_found' }
    const status = rows[0].status === 'active' ? 'paused' : 'active'
    await exec('UPDATE custom_promotions SET status = ? WHERE merchant_id = ? AND custom_promotion_id = ?', [status, merchantId, id])
    return { ok: true, status }
  })
}

// Section: Simulate redemption | check the basket again, then add it to the results
/**
 * Record one simulated redemption: checks the basket against the promotion again on the server first.
 * @param {string} merchantId
 * @param {string} id
 * @param {{basketCents: number, dayOfWeek: number, time: string}} checkout
 * @returns {Promise<{ok: true, discountCents: number, customerPaysCents: number} | {ok: false, reason: 'not_found' | 'not_eligible', message?: string}>}
 */
export async function recordCustomRedemption(merchantId, id, { basketCents, dayOfWeek, time }) {
  if (!isUuid(id)) return { ok: false, reason: 'not_found' }
  return withTransaction(async (exec) => {
    const rows = await exec(`SELECT ${COLUMNS} FROM custom_promotions WHERE merchant_id = ? AND custom_promotion_id = ? FOR UPDATE`, [merchantId, id])
    if (rows.length === 0) return { ok: false, reason: 'not_found' }
    const promo = toPromotion(rows[0])
    const check = applyPromotion(promo, basketCents, { dayOfWeek, time })
    if (!check.eligible) return { ok: false, reason: 'not_eligible', message: check.reason ?? undefined }
    // Section: Results maths | add the sale and the estimated extra sales
    const extra = Math.max(0, basketCents - promo.typicalSpendCents)
    await exec(
      `UPDATE custom_promotions SET redemptions = redemptions + 1, sales_cents = sales_cents + ?, estimated_extra_cents = estimated_extra_cents + ?
        WHERE merchant_id = ? AND custom_promotion_id = ?`,
      [basketCents, extra, merchantId, id],
    )
    return { ok: true, discountCents: check.discountCents, customerPaysCents: check.customerPaysCents }
  })
}
