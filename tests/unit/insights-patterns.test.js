import { describe, expect, it } from 'vitest'
import { addDays } from '../../lib/dates.js'
import { buildInsightsModel } from '../../lib/insights/model.js'
import { buildPatternsModel, monthEstimate } from '../../lib/insights/patterns.js'

/** Flat daily sales from `from` to `to`. */
function flat(from, to, cents = 1000, txn = 4) {
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ day: d, channel: 'nets_qr', grossCents: cents, txnCount: txn, failedCount: 0 })
  return out
}

describe('monthEstimate', () => {
  it('adds the days so far to the weekday averages of the last 4 weeks for the days left', () => {
    // 10 Nov 2026: days 1-9 so far (9 x $10), days 10-30 at $10 a day.
    expect(monthEstimate({ rows: flat('2026-10-01', '2026-11-09'), today: '2026-11-10' })).toBe(30000)
  })

  it('has no estimate without any sales in the last 4 weeks', () => {
    expect(monthEstimate({ rows: [], today: '2026-11-10' })).toBeNull()
  })
})

describe('buildPatternsModel', () => {
  const span = { from: '2026-11-02', to: '2026-11-29' } // 4 whole weeks, Mon to Sun
  const rows = flat('2026-10-01', '2026-11-29')
  // Mondays 12:00 strongest, Mondays 13:00 next, Tuesday 12:00 small; 9:00-14:00 open.
  const heat = [
    { dow: 0, hour: 12, grossCents: 40000 },
    { dow: 0, hour: 13, grossCents: 20000 },
    { dow: 1, hour: 12, grossCents: 4000 },
    { dow: 2, hour: 9, grossCents: 2000 },
    { dow: 3, hour: 14, grossCents: 2000 },
  ]
  const base = buildInsightsModel({ range: '4w', today: '2026-11-30', rows, heat, span })
  const m = buildPatternsModel({ base, rows, heat, today: '2026-11-30', span, mode: 'live' })

  it('makes a weekday x open-hour grid, darkest for the busiest cell', () => {
    expect(m.heat.hours).toEqual([9, 10, 11, 12, 13, 14])
    expect(m.heat.cells).toHaveLength(7 * 6)
    const top = m.heat.cells.find((c) => c.dow === 0 && c.hour === 12)
    expect(top).toMatchObject({ level: 4, avgCents: 10000 })
    expect(top.tip).toBe('Mon 12–1 pm: $100 on average')
    expect(m.heat.cells.find((c) => c.dow === 6 && c.hour === 9).level).toBe(0)
  })

  it('works out the average spend per sale for each weekday', () => {
    expect(m.avgSpend.bars).toHaveLength(7)
    expect(m.avgSpend.bars[0]).toMatchObject({ label: 'Mon', grossCents: 250 })
  })

  it('ends the monthly trend with a finished month (no empty "so far" month after it)', () => {
    const done = buildPatternsModel({ base, rows, heat, today: '2026-11-30', span, mode: 'month' })
    expect(done.trend.bars.some((b) => b.partial)).toBe(false)
    expect(done.trend.note).not.toMatch(/so far/)
    expect(buildPatternsModel({ base, rows, heat, today: '2026-11-30', span, mode: 'live' }).trend).toBe(base.trend)
  })

  it('estimates this month, but not for a finished month', () => {
    expect(m.estimate).toMatchObject({ cents: 30000, label: 'Estimate, not a promise' })
    const done = buildPatternsModel({ base, rows, heat, today: '2026-11-30', span, mode: 'month' })
    expect(done.estimate).toBeNull()
  })
})
