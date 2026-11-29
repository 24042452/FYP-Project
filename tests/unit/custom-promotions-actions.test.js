import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/data/merchant', () => ({ requirePage: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ getSessionUser: vi.fn() }))
vi.mock('@/lib/data/customPromotions', () => ({
  createCustomPromotion: vi.fn(),
  getCustomPromotion: vi.fn(),
  toggleCustomPromotion: vi.fn(),
  recordCustomRedemption: vi.fn(),
}))

const { requirePage } = await import('@/lib/data/merchant')
const { getSessionUser } = await import('@/lib/auth/session')
const data = await import('@/lib/data/customPromotions')
const { createCustomPromotionAction, toggleCustomPromotionAction, simulateRedemptionAction } = await import(
  '../../app/(portal)/campaigns/custom-actions.js'
)

const OWNER = { id: 'm1', role: 'owner', readOnly: false, tier: 'merchant', outletId: null }
const PROMO = { id: 'p1', outletId: null, code: 'SAVE5' }

/** @param {Record<string, string | string[]>} fields */
function form(fields) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x)
  return fd
}
const GOOD = {
  title: 'Afternoon treat', code: 'TREAT', discountType: 'percent', discountValue: '10', minimumSpend: '0.00',
  days: ['0', '1'], startTime: '14:00', endTime: '17:00', status: 'active', outletId: 'all',
}
const as = (/** @type {any} */ over) => vi.mocked(requirePage).mockResolvedValue(/** @type {any} */ ({ ...OWNER, ...over }))

beforeEach(() => {
  as({})
  vi.mocked(getSessionUser).mockResolvedValue({ id: 'u1', email: 'a@b.c', name: 'Tan' })
  vi.mocked(data.createCustomPromotion).mockResolvedValue({ ok: true, id: 'p9' })
  vi.mocked(data.getCustomPromotion).mockResolvedValue(/** @type {any} */ (PROMO))
  vi.mocked(data.toggleCustomPromotion).mockResolvedValue({ ok: true, status: 'paused' })
  vi.mocked(data.recordCustomRedemption).mockResolvedValue({ ok: true, discountCents: 400, customerPaysCents: 3600 })
})
afterEach(() => vi.clearAllMocks())

describe('createCustomPromotionAction', () => {
  it('saves a checked promotion for the whole business', async () => {
    const r = await createCustomPromotionAction(null, form(GOOD))
    expect(r).toEqual({ ok: true, message: 'Started. Customers can use TREAT.' })
    expect(data.createCustomPromotion).toHaveBeenCalledWith('m1', expect.objectContaining({ code: 'TREAT', value: 10, days: [0, 1], outletId: null }), { userId: 'u1' })
  })

  it("puts an outlet manager's promotion at their own outlet, whatever the form says", async () => {
    as({ role: 'outlet_manager', tier: 'outlet', outletId: 'o1' })
    await createCustomPromotionAction(null, form({ ...GOOD, outletId: 'o2' }))
    expect(data.createCustomPromotion).toHaveBeenCalledWith('m1', expect.objectContaining({ outletId: 'o1' }), { userId: 'u1' })
  })

  it('refuses view-only people and bad forms', async () => {
    as({ readOnly: true, role: 'hq_owner' })
    expect(await createCustomPromotionAction(null, form(GOOD))).toEqual({ ok: false, message: 'Only the owner or an outlet manager can do this.' })
    as({ role: 'accountant' })
    expect((await createCustomPromotionAction(null, form(GOOD))).ok).toBe(false)
    as({})
    expect(await createCustomPromotionAction(null, form({ ...GOOD, days: [] }))).toEqual({ ok: false, message: 'Choose at least one day.' })
    expect(data.createCustomPromotion).not.toHaveBeenCalled()
  })

  it('says when the code is taken', async () => {
    vi.mocked(data.createCustomPromotion).mockResolvedValue({ ok: false, reason: 'code_taken' })
    expect(await createCustomPromotionAction(null, form(GOOD))).toEqual({ ok: false, message: 'That promotion code is already in use.' })
  })
})

describe('toggleCustomPromotionAction', () => {
  it('pauses a promotion', async () => {
    expect(await toggleCustomPromotionAction(null, form({ id: 'p1' }))).toEqual({ ok: true, message: 'Paused.' })
  })

  it('stops an outlet manager changing an all-outlets promotion', async () => {
    as({ role: 'outlet_manager', tier: 'outlet', outletId: 'o1' })
    expect((await toggleCustomPromotionAction(null, form({ id: 'p1' }))).ok).toBe(false)
    expect(data.toggleCustomPromotion).not.toHaveBeenCalled()
  })
})

describe('simulateRedemptionAction', () => {
  it('records a redemption and says what the customer paid', async () => {
    const r = await simulateRedemptionAction(null, form({ id: 'p1', basket: '40.00', day: '1', time: '15:00' }))
    expect(r).toEqual({ ok: true, message: 'Demo redemption recorded: $40.00 basket, $4.00 discount, $36.00 due.' })
    expect(data.recordCustomRedemption).toHaveBeenCalledWith('m1', 'p1', { basketCents: 4000, dayOfWeek: 1, time: '15:00' })
  })

  it('passes on why a checkout does not qualify', async () => {
    vi.mocked(data.recordCustomRedemption).mockResolvedValue({ ok: false, reason: 'not_eligible', message: 'This promotion is not active.' })
    expect(await simulateRedemptionAction(null, form({ id: 'p1', basket: '40.00', day: '1', time: '15:00' }))).toEqual({ ok: false, message: 'This promotion is not active.' })
  })

  it('refuses a bad basket', async () => {
    expect((await simulateRedemptionAction(null, form({ id: 'p1', basket: 'abc', day: '1', time: '15:00' }))).ok).toBe(false)
  })
})
