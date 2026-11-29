import { describe, expect, it } from 'vitest'
import { buildSuggestions, tagOutlet } from '../../lib/insights/suggestions.js'
import { FAILURE_CODES } from '../../lib/failure-codes.js'

// Every rule shows just above its threshold and stays quiet just below it.

const base = {
  quiet: null,
  mix: [],
  fees: null,
  failed: null,
  bestDay: null,
  outlets: [],
  refunds: null,
  monthTrack: null,
}
const ids = (over) => buildSuggestions({ ...base, ...over }).map((s) => s.id)
const one = (over, id) => buildSuggestions({ ...base, ...over }).find((s) => s.id === id)

describe('buildSuggestions', () => {
  it('gives nothing for an empty summary', () => {
    expect(buildSuggestions(base)).toEqual([])
  })

  it('quiet_time: a quiet stretch links to your own promotions', () => {
    expect(one({ quiet: { start: 15, end: 17, share: 3 } }, 'quiet_time')).toMatchObject({ tab: 'patterns', href: '/campaigns?view=own' })
    expect(ids({ quiet: null })).not.toContain('quiet_time')
  })

  it('main_payment: from 40% of sales', () => {
    expect(one({ mix: [{ channel: 'nets_qr', label: 'NETS QR', pct: 40 }] }, 'main_payment')).toMatchObject({ tab: 'payments', href: '/offers' })
    expect(ids({ mix: [{ channel: 'nets_qr', label: 'NETS QR', pct: 39 }] })).not.toContain('main_payment')
  })

  it('fees_rising: fees up 10% or more while sales rose less', () => {
    const fees = { curr: 1100, prev: 1000, salesCurr: 10500, salesPrev: 10000, topChannelLabel: 'Cards' }
    expect(one({ fees }, 'fees_rising').text).toContain('Cards')
    expect(ids({ fees: { ...fees, curr: 1099 } })).not.toContain('fees_rising')
    expect(ids({ fees: { ...fees, salesCurr: 12000 } })).not.toContain('fees_rising')
  })

  it("failed_payments: from 3%, with the top reason's action", () => {
    const s = one({ failed: { rate: 0.03, topCode: '51' } }, 'failed_payments')
    expect(s).toMatchObject({ tab: 'payments', href: '/transactions?status=failed' })
    expect(s.text).toContain(FAILURE_CODES['51'].action)
    expect(ids({ failed: { rate: 0.029, topCode: '51' } })).not.toContain('failed_payments')
    expect(one({ failed: { rate: 0.05, topCode: 'ZZ' } }, 'failed_payments').text).not.toContain('undefined')
  })

  it('best_day: from 15% above the other days', () => {
    expect(one({ bestDay: { name: 'Saturday', abovePct: 15 } }, 'best_day').title).toContain('Saturday')
    expect(ids({ bestDay: { name: 'Saturday', abovePct: 14 } })).not.toContain('best_day')
  })

  it('outlet_needs_look: one per outlet that needs a look', () => {
    const outlets = [{ name: 'Bedok', tag: 'needs_look', why: 'Sales down 12%.' }, { name: 'Tampines', tag: null, why: null }]
    const s = buildSuggestions({ ...base, outlets }).filter((x) => x.id === 'outlet_needs_look')
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ tab: 'outlets', href: '/insights?tab=outlets' })
    expect(s[0].title).toContain('Bedok')
  })

  it('refunds_rising: up 25% or more and at least 5 refunds', () => {
    expect(one({ refunds: { curr: { count: 5, cents: 5000 }, prev: { count: 4, cents: 4000 } } }, 'refunds_rising')).toMatchObject({ href: '/disputes' })
    expect(ids({ refunds: { curr: { count: 4, cents: 4000 }, prev: { count: 3, cents: 3000 } } })).not.toContain('refunds_rising')
    expect(ids({ refunds: { curr: { count: 6, cents: 6000 }, prev: { count: 5, cents: 5000 } } })).not.toContain('refunds_rising')
  })

  it('month_on_track: 5% or more either way against last month', () => {
    const track = one({ monthTrack: { estimateCents: 16104321, lastMonthCents: 15000000, lastMonthName: 'October' } }, 'month_on_track')
    expect(track.text).toContain('October')
    expect(track.title).toBe('On track for about $161,000 this month')
    expect(ids({ monthTrack: { estimateCents: 95000, lastMonthCents: 100000, lastMonthName: 'October' } })).toContain('month_on_track')
    expect(ids({ monthTrack: { estimateCents: 104000, lastMonthCents: 100000, lastMonthName: 'October' } })).not.toContain('month_on_track')
  })

  it('puts the most important first', () => {
    const all = ids({
      quiet: { start: 15, end: 17, share: 3 },
      mix: [{ channel: 'nets_qr', label: 'NETS QR', pct: 50 }],
      failed: { rate: 0.1, topCode: '51' },
      bestDay: { name: 'Saturday', abovePct: 30 },
    })
    expect(all).toEqual(['failed_payments', 'quiet_time', 'main_payment', 'best_day'])
  })
})

describe('tagOutlet', () => {
  it('says "needs a look" when sales fell 10% or more, or more than 5% of payments failed', () => {
    expect(tagOutlet({ grossCents: 9000, attempts: 100, failed: 1 }, 10000)).toEqual({ tag: 'needs_look', why: 'Sales down 10% on the period before.' })
    expect(tagOutlet({ grossCents: 9100, attempts: 100, failed: 1 }, 10000)).toEqual({ tag: null, why: null })
    expect(tagOutlet({ grossCents: 10000, attempts: 100, failed: 6 }, 10000)).toEqual({ tag: 'needs_look', why: '6% of payments failed.' })
    expect(tagOutlet({ grossCents: 10000, attempts: 100, failed: 5 }, 10000)).toEqual({ tag: null, why: null })
    expect(tagOutlet({ grossCents: 500, attempts: 3, failed: 0 }, 0)).toEqual({ tag: null, why: null })
  })
})

describe('small fixes', () => {
  it('refunds_rising: counts refunds starting from none, and measures the rise by amount like the Payments tab', () => {
    expect(one({ refunds: { curr: { count: 20, cents: 9000 }, prev: { count: 0, cents: 0 } } }, 'refunds_rising')).toMatchObject({ title: 'Refunds have started: 20 so far' })
    expect(ids({ refunds: { curr: { count: 6, cents: 5000 }, prev: { count: 3, cents: 4500 } } })).not.toContain('refunds_rising') // +100% by count, +11% by amount
    expect(one({ refunds: { curr: { count: 5, cents: 6000 }, prev: { count: 5, cents: 4000 } } }, 'refunds_rising').title).toBe('Refunds are up 50%')
  })

  it('fees_rising: says where the rise came from without claiming why', () => {
    const fees = { curr: 1100, prev: 1000, salesCurr: 10500, salesPrev: 10000, topChannelLabel: 'Cards' }
    expect(one({ fees }, 'fees_rising').text).toBe('Sales changed by +5%. Most of the rise in fees came from Cards.')
  })
})
