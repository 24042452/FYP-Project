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
