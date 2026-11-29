import { describe, expect, it } from 'vitest'
import { buildOutletsModel } from '../../lib/insights/outlets.js'

const stat = (id, name, grossCents, successes, attempts, failed) => ({ id, name, grossCents, successes, attempts, failed })

// Three outlets: A grows, B falls 12%, C has 6% failed payments; D is new (nothing before).
const stats = [
  stat('a', 'Alpha', 50000, 100, 102, 2),
  stat('b', 'Beta', 26400, 60, 61, 1),
  stat('c', 'Gamma', 23600, 47, 50, 3),
]
const prevStats = [stat('a', 'Alpha', 40000, 80, 80, 0), stat('b', 'Beta', 30000, 70, 70, 0), stat('c', 'Gamma', 23600, 47, 47, 0)]
const weekly = [
  { outletId: 'a', weekStart: '2026-11-16', grossCents: 20000 },
  { outletId: 'a', weekStart: '2026-11-23', grossCents: 30000 },
  { outletId: 'b', weekStart: '2026-11-23', grossCents: 26400 },
]
const channels = [
  { outletId: 'a', channel: 'nets_qr', grossCents: 30000 },
  { outletId: 'a', channel: 'card', grossCents: 20000 },
  { outletId: 'b', channel: 'card', grossCents: 26400 },
]
const weekdays = [
  { outletId: 'a', dow: 5, grossCents: 20000 },
  { outletId: 'a', dow: 1, grossCents: 5000 },
  { outletId: 'b', dow: 0, grossCents: 9000 },
]

describe('buildOutletsModel', () => {
  const m = buildOutletsModel({ stats, prevStats, weekly, channels, weekdays })

  it('sorts outlets by sales and tags the top one and those that need a look', () => {
    expect(m.rows.map((r) => r.name)).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(m.rows[0].tags).toEqual(['top'])
    expect(m.rows[1]).toMatchObject({ tags: ['needs_look'], why: 'Sales down 12% on the period before.' })
    expect(m.rows[2]).toMatchObject({ tags: ['needs_look'], why: '6% of payments failed.' })
  })

  it('gives each outlet its share, change, average spend, failed rate and busiest day', () => {
    expect(m.rows.reduce((t, r) => t + r.sharePct, 0)).toBe(100)
    expect(m.rows[0]).toMatchObject({ sharePct: 50, change: { text: '▲ 25%' }, avgSpendCents: 500, failedRate: 2, busiestDay: 'Saturdays' })
  })

  it('says "New" for an outlet with no sales before', () => {
    const fresh = buildOutletsModel({ stats: [...stats, stat('d', 'Delta', 1000, 2, 2, 0)], prevStats, weekly, channels, weekdays })
    expect(fresh.rows.find((r) => r.name === 'Delta').change.text).toBe('New')
  })

  it('plots only whole weeks inside the period, so part-weeks never look like a drop', () => {
    const part = buildOutletsModel({
      stats, prevStats, channels, weekdays,
      weekly: [...weekly, { outletId: 'a', weekStart: '2026-11-30', grossCents: 900 }],
      span: { from: '2026-11-17', to: '2026-11-29' },
    })
    expect(part.lines.weeks).toEqual(['2026-11-23'])
  })

  it('draws one line per outlet over the weeks, and a payment mix per outlet', () => {
    expect(m.lines.weeks).toEqual(['2026-11-16', '2026-11-23'])
    expect(m.lines.series.find((s) => s.name === 'Beta').points).toEqual([0, 26400])
    expect(m.mix.find((x) => x.name === 'Alpha').parts).toEqual([
      { channel: 'nets_qr', label: 'NETS QR', pct: 60, cents: 30000 },
      { channel: 'card', label: 'Cards', pct: 40, cents: 20000 },
    ])
  })
})
