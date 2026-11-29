import { describe, expect, it } from 'vitest'
import { calculateGroupPricing, discountForOrder, validateGroupBuyConfig } from '../../lib/group-buys/rules.js'

const config = {
  title: 'Weekend group deal',
  flow: 'split_link',
  minMembers: 2,
  maxMembers: 4,
  durationMinutes: 120,
  hostItemCents: 1000,
  hostVoucherCents: 200,
  reward: {
    type: 'tiered_percent',
    tiers: [
      { members: 2, percent: 5 },
      { members: 3, percent: 10 },
      { members: 4, percent: 15 },
    ],
  },
}

describe('validateGroupBuyConfig', () => {
  it('accepts a bounded tiered discount and trims the title', () => {
    const result = validateGroupBuyConfig({ ...config, title: ' Weekend group deal ' })
    expect(result.ok).toBe(true)
    expect(result.value.title).toBe('Weekend group deal')
  })

  it('enforces the 20-person limit and a first tier at the minimum', () => {
    expect(validateGroupBuyConfig({ ...config, maxMembers: 21 }).ok).toBe(false)
    expect(validateGroupBuyConfig({
      ...config,
      reward: { type: 'tiered_percent', tiers: [{ members: 3, percent: 5 }] },
    })).toMatchObject({ ok: false, error: 'The first reward tier must start at the minimum group size.' })
  })

  it('rejects tiers whose discount does not increase', () => {
    expect(validateGroupBuyConfig({
      ...config,
      reward: {
        type: 'tiered_percent',
        tiers: [{ members: 2, percent: 10 }, { members: 3, percent: 5 }],
      },
    }).ok).toBe(false)
  })
})

describe('group pricing', () => {
  it('selects the highest unlocked tier and caps the discount at the order amount', () => {
    expect(discountForOrder(config, 3, 10_000)).toBe(1000)
    expect(discountForOrder(config, 4, 500)).toBe(75)
  })

  it('removes the group discount when cancellations take the group below minimum', () => {
    const pricing = calculateGroupPricing({
      config,
      members: [
        { active: true, items: [{ amountCents: 1000 }] },
        { active: false, items: [{ amountCents: 2000 }] },
      ],
    })
    expect(pricing).toMatchObject({ memberCount: 1, baseCents: 1000, discountCents: 0, dueCents: 1000 })
  })

  it('caps a fixed discount at the member order total', () => {
    expect(discountForOrder({ minMembers: 2, reward: { type: 'flat_fixed', valueCents: 500 } }, 2, 300)).toBe(300)
  })
})
