import { describe, expect, it } from 'vitest'
import { applyPromotion, canChangeCustom, ruleText, scheduleText, validateCustomPromotion } from '@/lib/promotions/custom'

const rule = {
  status: 'active',
  discountType: 'percent',
  value: 10,
  minSpendCents: 3000,
  days: [0, 1, 2, 3, 4],
  startTime: '14:00',
  endTime: '17:00',
}

describe('applyPromotion', () => {
  it('applies a qualifying percentage discount to the basket', () => {
    expect(applyPromotion(rule, 4000, { dayOfWeek: 1, time: '15:00' })).toEqual({
      eligible: true,
      reason: null,
      discountCents: 400,
      customerPaysCents: 3600,
    })
  })

  it('does not apply below the minimum spend or outside the schedule', () => {
    expect(applyPromotion(rule, 2900, { dayOfWeek: 1, time: '15:00' }).reason).toMatch(/minimum spend/)
    expect(applyPromotion(rule, 4000, { dayOfWeek: 5, time: '15:00' }).reason).toMatch(/day/)
    expect(applyPromotion(rule, 4000, { dayOfWeek: 1, time: '17:00' }).reason).toMatch(/time/)
  })

  it('caps fixed discounts at the basket total and rejects inactive offers', () => {
    expect(applyPromotion({ ...rule, discountType: 'fixed', value: 5000 }, 2500, { dayOfWeek: 1, time: '15:00' }))
      .toMatchObject({ eligible: false, discountCents: 0, customerPaysCents: 2500 })
    expect(applyPromotion({ ...rule, minSpendCents: 0, discountType: 'fixed', value: 5000 }, 2500, { dayOfWeek: 1, time: '15:00' }))
      .toMatchObject({ eligible: true, discountCents: 2500, customerPaysCents: 0 })
    expect(applyPromotion({ ...rule, status: 'paused' }, 4000, { dayOfWeek: 1, time: '15:00' }).eligible).toBe(false)
  })
})

const form = {
  title: 'Afternoon treat', code: '', discountType: 'percent', discountValue: '10', minimumSpend: '0.00',
  days: ['0', '1', '2'], startTime: '14:00', endTime: '17:00', status: 'active',
}

describe('validateCustomPromotion', () => {
  it('accepts a good form and makes a code from the name', () => {
    expect(validateCustomPromotion(form)).toEqual({
      ok: true,
      value: { title: 'Afternoon treat', code: 'AFTERNOONT', discountType: 'percent', value: 10, minSpendCents: 0, days: [0, 1, 2], startTime: '14:00', endTime: '17:00', status: 'active' },
    })
  })

  it('stores money discounts in cents and keeps drafts as drafts', () => {
    const r = validateCustomPromotion({ ...form, discountType: 'fixed', discountValue: '4.50', minimumSpend: '30', code: 'save-5', status: 'draft' })
    expect(r).toMatchObject({ ok: true, value: { code: 'SAVE-5', value: 450, minSpendCents: 3000, status: 'draft' } })
  })

  it('refuses bad input with a plain message', () => {
    expect(validateCustomPromotion({ ...form, title: 'ab' })).toMatchObject({ ok: false, error: expect.stringMatching(/name/) })
    expect(validateCustomPromotion({ ...form, discountValue: '101' })).toMatchObject({ ok: false, error: expect.stringMatching(/percentage/) })
    expect(validateCustomPromotion({ ...form, discountType: 'fixed', discountValue: '0' })).toMatchObject({ ok: false, error: expect.stringMatching(/amount/) })
    expect(validateCustomPromotion({ ...form, days: [] })).toMatchObject({ ok: false, error: expect.stringMatching(/day/) })
    expect(validateCustomPromotion({ ...form, days: ['7'] })).toMatchObject({ ok: false })
    expect(validateCustomPromotion({ ...form, endTime: '14:00' })).toMatchObject({ ok: false, error: expect.stringMatching(/end time/) })
    expect(validateCustomPromotion({ ...form, code: 'a!' })).toMatchObject({ ok: false, error: expect.stringMatching(/code/) })
    expect(validateCustomPromotion({ ...form, discountType: 'cashback' })).toMatchObject({ ok: false })
  })
})

describe('wording and access', () => {
  const money = (c) => `$${(c / 100).toFixed(2)}`

  it('describes the rule and the schedule', () => {
    expect(ruleText({ discountType: 'percent', value: 10 }, money)).toBe('10% off')
    expect(ruleText({ discountType: 'free_item', value: 450 }, money)).toBe('Free item worth $4.50')
    expect(scheduleText({ days: [0, 1, 2, 3, 4], startTime: '14:00', endTime: '17:00' })).toBe('Weekdays · 14:00–17:00')
    expect(scheduleText({ days: [4, 5, 6], startTime: '11:00', endTime: '20:00' })).toBe('Fri, Sat, Sun · 11:00–20:00')
  })

  it('lets an outlet manager change only a promotion at their own outlet', () => {
    expect(canChangeCustom({ role: 'owner' }, { outletId: null })).toBe(true)
    expect(canChangeCustom({ role: 'outlet_manager', outletId: 'a' }, { outletId: 'a' })).toBe(true)
    expect(canChangeCustom({ role: 'outlet_manager', outletId: 'a' }, { outletId: null })).toBe(false)
    expect(canChangeCustom({ role: 'outlet_manager', outletId: 'a' }, { outletId: 'b' })).toBe(false)
  })
})
