import { describe, expect, it } from 'vitest'
import { buildPaymentsModel } from '../../lib/insights/payments.js'
import { FAILURE_CODES } from '../../lib/failure-codes.js'

const row = (day, channel, grossCents, txnCount = 1, failedCount = 0, feeCents = 0) => ({ day, channel, grossCents, txnCount, failedCount, feeCents })
const span = { from: '2026-11-09', to: '2026-11-22' } // two whole weeks
const rows = [
  row('2026-11-09', 'nets_qr', 3000, 3),
  row('2026-11-10', 'card', 2000, 2),
  row('2026-11-16', 'nets_qr', 5000, 5),
  row('2026-11-17', 'card', 1000, 1),
  row('2026-11-08', 'card', 9999, 9), // outside the period
]
const stats = [
  { channel: 'nets_qr', attempts: 100, successes: 96, grossCents: 8000, feeCents: 64, failed: 4 },
  { channel: 'card', attempts: 50, successes: 50, grossCents: 3000, feeCents: 66, failed: 0 },
]
const failures = [
  { code: '51', count: 2 },
  { code: 'ZZ', count: 1 },
  { code: 'TO', count: 1 },
  { code: '05', count: 1 },
]

describe('buildPaymentsModel', () => {
  const m = buildPaymentsModel({ rows, stats, failures, refunds: { count: 6, cents: 6000 }, prevRefunds: { count: 4, cents: 4000 }, span })

  it('adds up each payment type per whole week', () => {
    expect(m.overTime.weeks).toEqual(['2026-11-09', '2026-11-16'])
    expect(m.overTime.series.find((s) => s.channel === 'nets_qr').cents).toEqual([3000, 5000])
    expect(m.overTime.series.find((s) => s.channel === 'card').cents).toEqual([2000, 1000])
  })

  it('works out the failure rate as failed out of attempts, overall and per type', () => {
    expect(m.failed.rate).toBeCloseTo(4 / 150)
    expect(m.failed.byChannel.find((c) => c.label === 'NETS QR').rate).toBe(4)
  })

  it('explains the top 3 failure reasons in plain words, with "Other reason" for unknown codes', () => {
    expect(m.failed.reasons).toHaveLength(3)
    expect(m.failed.reasons[0]).toMatchObject({ code: '51', plain: FAILURE_CODES['51'].plain, action: FAILURE_CODES['51'].action, count: 2 })
    expect(m.failed.reasons[1]).toMatchObject({ code: 'ZZ', plain: 'Other reason' })
  })

  it('shows fees per type as a share of that type\'s sales, to one decimal', () => {
    expect(m.fees.find((f) => f.channel === 'card')).toMatchObject({ cents: 66, pctOfSales: 2.2 })
    expect(m.fees.find((f) => f.channel === 'nets_qr')).toMatchObject({ cents: 64, pctOfSales: 0.8 })
  })

  it('gives average spend per type and the refund change', () => {
    expect(m.avgSpend.find((a) => a.channel === 'nets_qr').cents).toBe(83)
    expect(m.refunds).toMatchObject({ count: 6, cents: 6000, change: { text: '▲ 50%' } })
    expect(m.mix[0]).toMatchObject({ channel: 'nets_qr', pct: 73 })
  })
})
