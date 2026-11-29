import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { adminExecute, insertFixture, resetTestDb } from './helpers.js'
import {
  getChannelStats,
  getFailureReasons,
  getHourlyStats,
  getOutletChannels,
  getOutletStats,
  getOutletWeekdays,
  getOutletWeekly,
  getRefundTotals,
} from '../../lib/data/insights.js'
import { getDailySales } from '../../lib/data/sales.js'

// Insights v2 queries: totals per payment type, failure reasons, refunds and per-outlet figures, each only
// for the session merchant (and outlet when given).

const M = randomUUID()
const OTHER = randomUUID()
const A = randomUUID() // M's outlet A
const B = randomUUID() // M's outlet B
const X = randomUUID() // OTHER's outlet
const D = '2026-11-18' // a Wednesday (SGT); its week starts Monday 2026-11-16
const AT = '2026-11-18 04:00:00.000' // 12:00 SGT
const CARD = randomUUID()

async function txn({ id = randomUUID(), merchant = M, outlet = A, channel, status = 'success', amount, fee = 0, code = null }) {
  await adminExecute(
    `INSERT INTO transactions (transaction_id, merchant_id, outlet_id, channel, status, amount_cents, fee_cents, failure_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, merchant, outlet, channel, status, amount, fee, code, AT],
  )
  return id
}

beforeAll(async () => {
  await resetTestDb()
  await insertFixture({ merchants: [{ id: M }, { id: OTHER }] })
  await adminExecute(
    `INSERT INTO outlets (outlet_id, merchant_id, name) VALUES (?, ?, 'Alpha'), (?, ?, 'Beta'), (?, ?, 'Elsewhere')`,
    [A, M, B, M, X, OTHER],
  )
  await txn({ channel: 'nets_qr', amount: 1000, fee: 20 })
  await txn({ channel: 'nets_qr', amount: 2000, fee: 40 })
  await txn({ id: CARD, channel: 'card', amount: 3000, fee: 66 })
  await txn({ channel: 'card', status: 'failed', amount: 800, code: '51' })
  await txn({ channel: 'card', status: 'failed', amount: 900, code: 'TO' })
  await txn({ outlet: B, channel: 'enets', amount: 500, fee: 8 })
  await txn({ merchant: OTHER, outlet: X, channel: 'card', amount: 9999, fee: 99 })
  await adminExecute(
    `INSERT INTO refunds (refund_id, merchant_id, transaction_id, amount_cents, reason, refunded_at) VALUES (?, ?, ?, 1000, 'wrong_order', ?)`,
    [randomUUID(), M, CARD, AT],
  )
})

describe('getChannelStats', () => {
  it('counts attempts, successes, gross, fees and failures per payment type', async () => {
    const card = (await getChannelStats(M, D, D)).find((r) => r.channel === 'card')
    expect(card).toEqual({ channel: 'card', attempts: 3, successes: 1, grossCents: 3000, feeCents: 66, failed: 2 })
  })

  it('follows the outlet and never shows another merchant', async () => {
    expect((await getChannelStats(M, D, D, B)).map((r) => r.channel)).toEqual(['enets'])
    expect(await getChannelStats(M, D, D, X)).toEqual([])
    expect((await getChannelStats(OTHER, D, D)).map((r) => r.grossCents)).toEqual([9999])
  })
})

describe('getHourlyStats', () => {
  it('gives gross, successful payments and fees per Singapore hour for one day', async () => {
    expect(await getHourlyStats(M, D)).toEqual([{ hour: 12, grossCents: 6500, successes: 4, feeCents: 134 }])
    expect(await getHourlyStats(M, D, B)).toEqual([{ hour: 12, grossCents: 500, successes: 1, feeCents: 8 }])
    expect(await getHourlyStats(M, D, X)).toEqual([])
    expect(await getHourlyStats(OTHER, D)).toEqual([{ hour: 12, grossCents: 9999, successes: 1, feeCents: 99 }])
  })
})

describe('getDailySales fees', () => {
  it('adds the NETS fees of successful payments to each day and payment type', async () => {
    const card = (await getDailySales(M, D, D)).find((r) => r.channel === 'card')
    expect(card).toMatchObject({ grossCents: 3000, feeCents: 66 })
  })
})

describe('getFailureReasons', () => {
  it('lists failure codes of failed payments, most first', async () => {
    const reasons = await getFailureReasons(M, D, D)
    expect(reasons).toHaveLength(2)
    expect(reasons).toEqual(expect.arrayContaining([{ code: '51', count: 1 }, { code: 'TO', count: 1 }]))
    expect(await getFailureReasons(OTHER, D, D)).toEqual([])
    expect(await getFailureReasons(M, D, D, B)).toEqual([])
  })
})

describe('getRefundTotals', () => {
  it("adds up refunds, by the refunded payment's outlet", async () => {
    expect(await getRefundTotals(M, D, D)).toEqual({ count: 1, cents: 1000 })
    expect(await getRefundTotals(M, D, D, A)).toEqual({ count: 1, cents: 1000 })
    expect(await getRefundTotals(M, D, D, B)).toEqual({ count: 0, cents: 0 })
    expect(await getRefundTotals(OTHER, D, D)).toEqual({ count: 0, cents: 0 })
  })
})

describe('per-outlet figures', () => {
  it('lists every outlet of the merchant with its figures', async () => {
    const rows = await getOutletStats(M, D, D)
    expect(rows.map((r) => r.name)).toEqual(['Alpha', 'Beta'])
    expect(rows[0]).toEqual({ id: A, name: 'Alpha', grossCents: 6000, successes: 3, attempts: 5, failed: 2 })
    expect(rows[1]).toEqual({ id: B, name: 'Beta', grossCents: 500, successes: 1, attempts: 1, failed: 0 })
    expect((await getOutletStats(OTHER, D, D)).map((r) => r.id)).toEqual([X])
  })

  it('splits outlet sales by week (Monday), payment type and weekday', async () => {
    expect(await getOutletWeekly(M, D, D)).toEqual(
      expect.arrayContaining([{ outletId: A, weekStart: '2026-11-16', grossCents: 6000 }, { outletId: B, weekStart: '2026-11-16', grossCents: 500 }]),
    )
    expect(await getOutletChannels(M, D, D)).toEqual(
      expect.arrayContaining([
        { outletId: A, channel: 'nets_qr', grossCents: 3000 },
        { outletId: A, channel: 'card', grossCents: 3000 },
        { outletId: B, channel: 'enets', grossCents: 500 },
      ]),
    )
    expect(await getOutletWeekdays(M, D, D)).toEqual(expect.arrayContaining([{ outletId: A, dow: 2, grossCents: 6000 }]))
    for (const fn of [getOutletWeekly, getOutletChannels, getOutletWeekdays]) {
      const rows = await fn(OTHER, D, D)
      expect(rows.every((r) => r.outletId === X)).toBe(true)
    }
  })
})
