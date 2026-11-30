import { describe, expect, it } from 'vitest'
import { insightsHref } from '../../lib/insights/links.js'

describe('insightsHref', () => {
  it('leaves out the defaults', () => {
    expect(insightsHref({ tab: 'overview', period: 'day', range: '3m' })).toBe('/insights')
    expect(insightsHref({ tab: 'patterns', period: 'day', range: '3m' })).toBe('/insights?tab=patterns')
  })

  it('keeps the setting each tab uses: the period on Overview, the range on the others', () => {
    expect(insightsHref({ tab: 'overview', period: 'week', range: '6m' })).toBe('/insights?period=week')
    expect(insightsHref({ tab: 'patterns', period: 'week', range: '4w' })).toBe('/insights?tab=patterns&range=4w')
    expect(insightsHref({ tab: 'outlets', period: 'month', range: '6m' })).toBe('/insights?tab=outlets&range=6m')
  })
})

describe('insightsHref: the week on Sales patterns', () => {
  it('keeps the chosen week and compare on Sales patterns only', () => {
    expect(insightsHref({ tab: 'patterns', period: 'day', range: '3m', week: '2026-11-23', compare: true })).toBe('/insights?tab=patterns&week=2026-11-23&compare=1')
    expect(insightsHref({ tab: 'patterns', period: 'day', range: '4w', week: null, compare: false })).toBe('/insights?tab=patterns&range=4w')
    expect(insightsHref({ tab: 'payments', period: 'day', range: '3m', week: '2026-11-23', compare: true })).toBe('/insights?tab=payments')
  })
})
