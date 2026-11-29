import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { adminExecute, insertFixture, resetTestDb } from './helpers.js'
import {
  createCustomPromotion,
  getCustomPromotion,
  listCustomPromotions,
  recordCustomRedemption,
  toggleCustomPromotion,
} from '../../lib/data/customPromotions.js'

const M = randomUUID()
const OTHER = randomUUID()
const USER = randomUUID()
const O_BEDOK = randomUUID()
const O_TAMPINES = randomUUID()
const O_OTHER = randomUUID()

const promo = (over = {}) => ({
  title: 'Afternoon treat', code: 'TREAT', discountType: 'percent', value: 10, minSpendCents: 3000,
  days: [0, 1, 2, 3, 4], startTime: '14:00', endTime: '17:00', status: 'active', outletId: null, ...over,
})

beforeAll(async () => {
  await resetTestDb()
  await insertFixture({ merchants: [{ id: M }, { id: OTHER }] })
  await adminExecute('INSERT INTO users (user_id, email, password_hash, name) VALUES (?, ?, ?, ?)', [USER, `${USER}@t.test`, 'x', 'T'])
  await adminExecute(
    `INSERT INTO outlets (outlet_id, merchant_id, name) VALUES (?, ?, 'Bedok'), (?, ?, 'Tampines'), (?, ?, 'Elsewhere')`,
    [O_BEDOK, M, O_TAMPINES, M, O_OTHER, OTHER],
  )
})
beforeEach(() => adminExecute('DELETE FROM custom_promotions'))

describe('custom promotions', () => {
  it('saves and lists a promotion with its rule and zero results', async () => {
    const r = await createCustomPromotion(M, promo(), { userId: USER })
    expect(r.ok).toBe(true)
    expect(await listCustomPromotions(M)).toEqual([
      expect.objectContaining({
        title: 'Afternoon treat', code: 'TREAT', discountType: 'percent', value: 10, minSpendCents: 3000, days: [0, 1, 2, 3, 4],
        startTime: '14:00', endTime: '17:00', outletId: null, status: 'active', redemptions: 0, salesCents: 0, averageSpendCents: 0,
        typicalSpendCents: 1380, sample: false,
      }),
    ])
  })

  it('refuses a code already used by the same merchant, but not by another', async () => {
    await createCustomPromotion(M, promo(), { userId: USER })
    expect(await createCustomPromotion(M, promo({ title: 'Other' }), { userId: USER })).toEqual({ ok: false, reason: 'code_taken' })
    expect((await createCustomPromotion(OTHER, promo(), { userId: USER })).ok).toBe(true)
  })

  it("refuses another merchant's outlet", async () => {
    expect(await createCustomPromotion(M, promo({ outletId: O_OTHER }), { userId: USER })).toEqual({ ok: false, reason: 'bad_outlet' })
  })

  it('shows an outlet manager only promotions at their outlet or at all outlets', async () => {
    await createCustomPromotion(M, promo({ code: 'ALL' }), { userId: USER })
    await createCustomPromotion(M, promo({ code: 'BEDOK', outletId: O_BEDOK }), { userId: USER })
    await createCustomPromotion(M, promo({ code: 'TAMP', outletId: O_TAMPINES }), { userId: USER })
    const codes = (await listCustomPromotions(M, { outletId: O_BEDOK })).map((p) => p.code).sort()
    expect(codes).toEqual(['ALL', 'BEDOK'])
  })

  it('keeps every merchant to its own promotions', async () => {
    const r = await createCustomPromotion(M, promo(), { userId: USER })
    if (!r.ok) throw new Error('setup')
    expect(await listCustomPromotions(OTHER)).toEqual([])
    expect(await getCustomPromotion(OTHER, r.id)).toBeNull()
    expect(await toggleCustomPromotion(OTHER, r.id)).toEqual({ ok: false, reason: 'not_found' })
    expect((await recordCustomRedemption(OTHER, r.id, { basketCents: 4000, dayOfWeek: 1, time: '15:00' })).ok).toBe(false)
  })

  it('pauses and switches on', async () => {
    const r = await createCustomPromotion(M, promo(), { userId: USER })
    if (!r.ok) throw new Error('setup')
    expect(await toggleCustomPromotion(M, r.id)).toEqual({ ok: true, status: 'paused' })
    expect(await toggleCustomPromotion(M, r.id)).toEqual({ ok: true, status: 'active' })
  })

  it('records a qualifying redemption and refuses one that does not qualify', async () => {
    const r = await createCustomPromotion(M, promo(), { userId: USER })
    if (!r.ok) throw new Error('setup')
    expect(await recordCustomRedemption(M, r.id, { basketCents: 4000, dayOfWeek: 1, time: '15:00' })).toEqual({
      ok: true, discountCents: 400, customerPaysCents: 3600,
    })
    expect(await recordCustomRedemption(M, r.id, { basketCents: 2000, dayOfWeek: 1, time: '15:00' })).toMatchObject({ ok: false, reason: 'not_eligible' })
    const after = await getCustomPromotion(M, r.id)
    expect(after).toMatchObject({ redemptions: 1, salesCents: 4000, averageSpendCents: 4000, estimatedExtraCents: 4000 - 1380 })
  })
})
