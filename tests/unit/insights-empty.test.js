import { describe, expect, it } from 'vitest'
import { tabHasData } from '../../lib/insights/empty.js'

describe('tabHasData', () => {
  it('shows "Not enough sales yet" for Payments and Outlets with no sales in the period', () => {
    expect(tabHasData('payments', { payments: { mix: [] } })).toBe(false)
    expect(tabHasData('payments', { payments: { mix: [{ channel: 'nets_qr', pct: 100 }] } })).toBe(true)
    expect(tabHasData('outlets', { outlets: { rows: [{ grossCents: 0 }, { grossCents: 0 }] } })).toBe(false)
    expect(tabHasData('outlets', { outlets: { rows: [{ grossCents: 0 }, { grossCents: 500 }] } })).toBe(true)
  })

  it('uses the Sales patterns model\'s own check, and always shows Overview (zeros are an answer for today)', () => {
    expect(tabHasData('patterns', { patterns: { hasData: false } })).toBe(false)
    expect(tabHasData('patterns', { patterns: { hasData: true } })).toBe(true)
    expect(tabHasData('overview', { overview: {} })).toBe(true)
  })
})
