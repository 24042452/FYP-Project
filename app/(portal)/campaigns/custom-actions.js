// Feature: Promotions | server actions for promotions the merchant builds themself (Your own)
'use server'

import { revalidatePath } from 'next/cache'
import { requirePage } from '@/lib/data/merchant'
import { getSessionUser } from '@/lib/auth/session'
import { createCustomPromotion, getCustomPromotion, recordCustomRedemption, toggleCustomPromotion } from '@/lib/data/customPromotions'
import { canTakeUp } from '@/lib/promotions/rules'
import { canChangeCustom, moneyInputToCents, validateCustomPromotion } from '@/lib/promotions/custom'
import { formatSGD } from '@/lib/money'

// Server actions for promotions a merchant builds themself. Who may act is checked here, on the server.

/** @typedef {{ok: true, message: string} | {ok: false, message: string}} ActionResult */

const VIEW_ONLY = 'Only the owner or an outlet manager can do this.'
const NOT_FOUND = "We couldn't find that promotion."
const NOT_YOURS = 'Only the owner can change a promotion that runs at more than one outlet.'

// Section: Who may act | only the owner or an outlet manager can build, pause or test their own promotions
async function actor() {
  const merchant = await requirePage('/campaigns')
  if (!canTakeUp(merchant)) return null
  const user = await getSessionUser()
  return user ? { merchant, userId: user.id } : null
}

/**
 * "Start promotion" / "Save as draft" on the Create a promotion form.
 * @param {unknown} _prev
 * @param {FormData} formData
 * @returns {Promise<ActionResult>}
 */
export async function createCustomPromotionAction(_prev, formData) {
  const who = await actor()
  if (!who) return { ok: false, message: VIEW_ONLY }
  const { merchant, userId } = who
  // Section: Create a promotion form check | title, code, discount, minimum spend, days and times
  const checked = validateCustomPromotion({
    title: formData.get('title'),
    code: formData.get('code'),
    discountType: formData.get('discountType'),
    discountValue: formData.get('discountValue'),
    minimumSpend: formData.get('minimumSpend'),
    days: formData.getAll('days'),
    startTime: formData.get('startTime'),
    endTime: formData.get('endTime'),
    status: formData.get('status'),
  })
  if (!checked.ok) return { ok: false, message: checked.error }
  // An outlet manager's promotion is always at their own outlet.
  const picked = String(formData.get('outletId') ?? 'all')
  const outletId = merchant.outletId ?? (picked === 'all' ? null : picked)
  // Section: Save the promotion | started or saved as a draft; the code must not already be in use
  const res = await createCustomPromotion(merchant.id, { ...checked.value, outletId }, { userId })
  if (!res.ok) return { ok: false, message: res.reason === 'code_taken' ? 'That promotion code is already in use.' : 'Pick one of your outlets.' }
  revalidatePath('/campaigns')
  return { ok: true, message: checked.value.status === 'draft' ? 'Saved as a draft.' : `Started. Customers can use ${checked.value.code}.` }
}

/**
 * Pause or switch on a promotion.
 * @param {unknown} _prev
 * @param {FormData} formData field `id`
 * @returns {Promise<ActionResult>}
 */
export async function toggleCustomPromotionAction(_prev, formData) {
  const who = await actor()
  if (!who) return { ok: false, message: VIEW_ONLY }
  const { merchant } = who
  const id = String(formData.get('id') ?? '')
  const promo = await getCustomPromotion(merchant.id, id)
  if (!promo) return { ok: false, message: NOT_FOUND }
  if (!canChangeCustom(merchant, promo)) return { ok: false, message: NOT_YOURS }
  // Section: Pause or switch on
  const res = await toggleCustomPromotion(merchant.id, id)
  if (!res.ok) return { ok: false, message: NOT_FOUND }
  revalidatePath('/campaigns')
  return { ok: true, message: res.status === 'active' ? 'Switched on.' : 'Paused.' }
}

/**
 * "Simulate redemption": counts one sample checkout that the promotion applies to.
 * @param {unknown} _prev
 * @param {FormData} formData fields `id`, `basket`, `day`, `time`
 * @returns {Promise<ActionResult>}
 */
export async function simulateRedemptionAction(_prev, formData) {
  const who = await actor()
  if (!who) return { ok: false, message: VIEW_ONLY }
  const { merchant } = who
  const id = String(formData.get('id') ?? '')
  // Section: Simulate redemption form check | basket total, checkout day and time
  const basketCents = moneyInputToCents(formData.get('basket'))
  const dayOfWeek = Number(formData.get('day'))
  const time = String(formData.get('time') ?? '')
  if (basketCents === null) return { ok: false, message: 'Enter a valid basket total.' }
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6 || !/^\d{2}:\d{2}$/.test(time)) {
    return { ok: false, message: 'Choose a checkout day and time.' }
  }
  const promo = await getCustomPromotion(merchant.id, id)
  if (!promo) return { ok: false, message: NOT_FOUND }
  if (!canChangeCustom(merchant, promo)) return { ok: false, message: NOT_YOURS }
  // Section: Record the demo redemption | works out the discount and what the customer pays
  const res = await recordCustomRedemption(merchant.id, id, { basketCents, dayOfWeek, time })
  if (!res.ok) return { ok: false, message: res.message ?? NOT_FOUND }
  revalidatePath('/campaigns')
  return {
    ok: true,
    message: `Demo redemption recorded: ${formatSGD(basketCents)} basket, ${formatSGD(res.discountCents)} discount, ${formatSGD(res.customerPaysCents)} due.`,
  }
}
