import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { adminExecute, insertFixture, resetTestDb } from './helpers.js'
import { loadInsights } from '../../lib/insights/load.js'

// The shared loader (page and downloads): what each tab loads, and when the Outlets tab applies.

const M = randomUUID()
const SOLO = randomUUID()
const A = randomUUID()
const B = randomUUID()
const S = randomUUID()
const NOW = '2026-11-29T07:30:00Z' // Sun 29 Nov, 15:30 Singapore

beforeAll(async () => {
  await resetTestDb()
  await insertFixture({ merchants: [{ id: M }, { id: SOLO }] })
  await adminExecute(`INSERT INTO outlets (outlet_id, merchant_id, name) VALUES (?, ?, 'Alpha'), (?, ?, 'Beta'), (?, ?, 'Only')`, [A, M, B, M, S, SOLO])
  for (const [id, merchant, outlet, at] of [
    [randomUUID(), M, A, '2026-11-29 02:00:00.000'], // 10:00 today
    [randomUUID(), M, B, '2026-11-22 02:00:00.000'], // last Sunday 10:00
    [randomUUID(), M, B, '2026-11-22 12:00:00.000'], // last Sunday 20:00 (later than "now" today)
    [randomUUID(), M, A, '2026-10-15 04:00:00.000'],
    [randomUUID(), SOLO, S, '2026-11-29 02:00:00.000'],
  ]) {
    await adminExecute(
      `INSERT INTO transactions (transaction_id, merchant_id, outlet_id, channel, status, amount_cents, fee_cents, created_at) VALUES (?, ?, ?, 'nets_qr', 'success', 2000, 20, ?)`,
      [id, merchant, outlet, at],
    )
  }
})

const merchant = (id) => ({ id, tradingName: 'Test', category: 'F&B', role: 'owner', tier: 'merchant', outletId: null })

describe('loadInsights', () => {
  it('loads the Overview and suggestions, not the other tabs', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'overview', period: 'day', range: '3m', nowIso: NOW })
    expect(r.overview.intake).toMatchObject({ grossCents: 2000, change: { text: 'No change' } })
    expect(r.patterns).toBeUndefined()
    expect(Array.isArray(r.suggestions)).toBe(true)
    expect(r.showOutlets).toBe(true)
  })

  it('compares this week with last week only up to the same hour today', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'overview', period: 'week', range: '3m', nowIso: NOW })
    expect(r.overview.compare.tiles.sales).toMatchObject({ cents: 2000, change: { text: 'No change' } })
  })

  it('has no Outlets tab for one outlet, or when an outlet is picked', async () => {
    expect((await loadInsights({ merchant: merchant(SOLO), outletId: null, tab: 'overview', period: 'day', range: '3m', nowIso: NOW })).showOutlets).toBe(false)
    const picked = await loadInsights({ merchant: merchant(M), outletId: A, tab: 'overview', period: 'day', range: '3m', nowIso: NOW })
    expect(picked.showOutlets).toBe(false)
    expect(picked.overview.intake.grossCents).toBe(2000)
  })

  it('loads Sales patterns with the heat map and this month\'s estimate', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'patterns', period: 'day', range: '3m', nowIso: NOW })
    expect(r.overview).toBeUndefined()
    expect(Array.isArray(r.patterns.heat.cells)).toBe(true)
    expect(r.patterns.estimate).toMatchObject({ label: 'Estimate, not a promise' })
    expect(r.patterns.findings).toBeDefined()
  })

  it('loads the Payments tab', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'payments', period: 'day', range: '3m', nowIso: NOW })
    expect(r.payments.mix[0]).toMatchObject({ channel: 'nets_qr', pct: 100 })
    expect(r.payments.fees[0]).toMatchObject({ channel: 'nets_qr', pctOfSales: 1 })
    expect(r.payments.refunds).toMatchObject({ count: 0, cents: 0 })
  })

  it('loads the Outlets tab only when it applies', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'outlets', period: 'day', range: '3m', nowIso: NOW })
    expect(r.outlets.rows.map((o) => o.name).sort()).toEqual(['Alpha', 'Beta'])
    const solo = await loadInsights({ merchant: merchant(SOLO), outletId: null, tab: 'outlets', period: 'day', range: '3m', nowIso: NOW })
    expect(solo.outlets).toBeUndefined()
  })

  it("gives the full report's Overview the same suggestions as the screen, whatever range is chosen", async () => {
    const screen = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'overview', period: 'day', range: '4w', nowIso: NOW })
    const full = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'all', period: 'day', range: '4w', nowIso: NOW })
    expect(full.overviewSuggestions).toEqual(screen.suggestions)
  })

  it('falls back to Overview inside the loader when Outlets does not apply (one load, not two)', async () => {
    const solo = await loadInsights({ merchant: merchant(SOLO), outletId: null, tab: 'outlets', period: 'day', range: '3m', nowIso: NOW, fallback: true })
    expect(solo.tab).toBe('overview')
    expect(solo.overview.intake).toBeDefined()
  })

  it('runs each identical query only once per load', async () => {
    const calls = []
    await loadInsights({ merchant: merchant(M), outletId: null, tab: 'payments', period: 'day', range: '3m', nowIso: NOW, onQuery: (key) => calls.push(key) })
    expect(new Set(calls).size).toBe(calls.length)
    expect(calls.length).toBeGreaterThan(0)
  })

  it('uses a whole finished month for Reports, for all outlets', async () => {
    const r = await loadInsights({ merchant: merchant(M), outletId: A, tab: 'overview', period: 'month', range: '3m', nowIso: NOW, month: '2026-10' })
    expect(r.overview.intake).toBeNull()
    expect(r.overview.compare.tiles.sales.cents).toBe(2000)
    expect(r.suggestions.some((s) => s.id === 'month_on_track')).toBe(false)
  })
})

describe('loadInsights: the week heat map', () => {
  it('shows the chosen week, and the week before when comparing', async () => {
    const last = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'patterns', period: 'day', range: '3m', nowIso: NOW, week: '2026-11-16' })
    expect(last.patterns.weekHeat.grids[0].title).toMatch(/^Last week, 16 – 22 Nov/)
    expect(last.patterns.weekHeat.grids[0].cells.reduce((t, c) => t + c.cents, 0)).toBe(4000)
    const both = await loadInsights({ merchant: merchant(M), outletId: null, tab: 'patterns', period: 'day', range: '3m', nowIso: NOW, compare: true })
    expect(both.patterns.weekHeat.grids.map((g) => g.label)).toEqual(['This week (so far)', 'Week before'])
    expect(both.patterns.weekHeat.compare).not.toBeNull()
  })

  it('follows the chosen outlet', async () => {
    const a = await loadInsights({ merchant: merchant(M), outletId: A, tab: 'patterns', period: 'day', range: '3m', nowIso: NOW, week: '2026-11-16' })
    expect(a.patterns.weekHeat.grids[0].cells.reduce((t, c) => t + c.cents, 0)).toBe(0) // last week's sales were at Beta
  })
})
