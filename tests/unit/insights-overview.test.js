import { describe, expect, it } from 'vitest'
import { buildOverviewModel } from '../../lib/insights/overview.js'

const hour = (h, cents, successes = 1, fee = 0) => ({ hour: h, grossCents: cents, successes, feeCents: fee })
const row = (day, channel, cents, txn = 1, failed = 0, fee = 0) => ({ day, channel, grossCents: cents, txnCount: txn, failedCount: failed, feeCents: fee })

// Sun 29 Nov 2026, 15:30 in Singapore.
const NOW = '2026-11-29T07:30:00Z'

describe('buildOverviewModel: Day', () => {
  const todayHours = [8, 9, 10, 11, 12, 13, 14, 15].map((h) => hour(h, 1000))
  const beforeHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((h) => hour(h, 900))
  const todayRows = [row('2026-11-29', 'nets_qr', 5000), row('2026-11-29', 'card', 3000)]
  const m = buildOverviewModel({
    period: 'day', nowIso: NOW, todayHours, beforeHours, todayRows,
    currRows: todayRows, prevRows: [row('2026-11-22', 'nets_qr', 7200)], prevFullRows: [row('2026-11-22', 'nets_qr', 12600)],
  })

  it('compares today so far with last Sunday up to the same hour', () => {
    expect(m.intake.grossCents).toBe(8000)
    expect(m.intake.change.text).toBe('▲ 18.5%') // 8 x 1000 vs 7 x 900 + half of 3 pm (it is 3:30)
    expect(m.intake.count).toBe(8)
    expect(m.intake.beforeCents).toBe(6750)
    expect(m.intake.beforeLabel).toBe('Last Sunday')
  })

  it('shows hours still to come with only last week\'s bar', () => {
    const future = m.compare.bars.filter((b) => b.future).map((b) => b.key)
    expect(future).toEqual(['16', '17', '18', '19', '20', '21'])
    expect(m.compare.bars.find((b) => b.key === '17')).toMatchObject({ thisCents: 0, beforeCents: 900 })
    expect(m.compare.labels).toEqual({ this: 'Today', before: 'Last Sunday' })
    expect(m.how).toBe('How to read this: each hour today next to the same hour last Sunday.')
    expect(m.compare.bars[0].tip).toContain('last Sunday')
  })

  it('sorts how customers paid, biggest first, with shares adding up to 100', () => {
    expect(m.intake.mix.map((x) => x.channel)).toEqual(['nets_qr', 'card'])
    expect(m.intake.mix.reduce((t, x) => t + x.pct, 0)).toBe(100)
    expect(m.intake.mix[0]).toMatchObject({ pct: 63, cents: 5000 })
  })
})

describe('buildOverviewModel: Week and Month', () => {
  it('labels the week Mon to Sun', () => {
    const m = buildOverviewModel({ period: 'week', nowIso: '2026-11-25T04:00:00Z', todayHours: [], beforeHours: [], todayRows: [], currRows: [], prevRows: [], prevFullRows: [] })
    expect(m.compare.bars.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(m.compare.bars.filter((b) => b.future).map((b) => b.label)).toEqual(['Thu', 'Fri', 'Sat', 'Sun'])
  })

  it('labels the month by weeks of the month', () => {
    const m = buildOverviewModel({ period: 'month', nowIso: '2026-11-29T04:00:00Z', todayHours: [], beforeHours: [], todayRows: [], currRows: [], prevRows: [], prevFullRows: [] })
    expect(m.compare.bars.map((b) => b.label)).toEqual(['1–7', '8–14', '15–21', '22–28', '29–30'])
  })

  it('works out the tiles from the same days before', () => {
    const m = buildOverviewModel({
      period: 'week', nowIso: '2026-11-25T04:00:00Z', todayHours: [], beforeHours: [], todayRows: [],
      currRows: [row('2026-11-23', 'nets_qr', 2000, 2, 0, 40)],
      prevRows: [row('2026-11-16', 'nets_qr', 1000, 2, 0, 20)],
      prevFullRows: [row('2026-11-16', 'nets_qr', 1000, 2, 0, 20), row('2026-11-20', 'nets_qr', 5000, 5, 0, 100)],
    })
    expect(m.compare.tiles.sales).toMatchObject({ cents: 2000, change: { text: '▲ 100%' } })
    expect(m.compare.tiles.avgSpend).toMatchObject({ cents: 1000, change: { text: '▲ 100%' } })
    expect(m.compare.tiles.fees).toMatchObject({ cents: 40, change: { text: '▲ 100%' } })
    expect(m.compare.bars.find((b) => b.label === 'Fri')).toMatchObject({ thisCents: 0, beforeCents: 5000, future: true })
  })
})

describe('buildOverviewModel: empty and month mode', () => {
  it('shows zeros and "No change" with no sales', () => {
    const m = buildOverviewModel({ period: 'day', nowIso: NOW, todayHours: [], beforeHours: [], todayRows: [], currRows: [], prevRows: [], prevFullRows: [] })
    expect(m.intake.grossCents).toBe(0)
    expect(m.intake.change.text).toBe('No change')
    expect(m.intake.mix).toEqual([])
  })

  it('has no "today" for a finished month', () => {
    const m = buildOverviewModel({ mode: 'month', month: '2026-10', period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows: [row('2026-10-05', 'card', 1000)], prevRows: [], prevFullRows: [] })
    expect(m.intake).toBeNull()
    expect(m.title).toBe('The month at a glance')
    expect(m.compare.labels).toEqual({ this: 'October', before: 'September' })
    expect(m.compare.bars.map((b) => b.label)).toEqual(['1–7', '8–14', '15–21', '22–28', '29–31'])
    expect(m.compare.tiles.sales.change.text).toBe('New')
  })
})

describe('buildOverviewModel: today is part of the week and month', () => {
  // Monday 30 Nov 2026, 09:30 in Singapore: only 9 am has sales so far today.
  const now = '2026-11-30T01:30:00Z'
  const lastMondayHours = [8, 9, 10, 11, 12, 13].map((h) => ({ hour: h, grossCents: 1000, successes: 2, feeCents: 10 }))
  const lastMondayRows = [row('2026-11-23', 'nets_qr', 6000, 12, 0, 60)]

  it('compares this week so far with last week up to the same hour today', () => {
    const m = buildOverviewModel({
      period: 'week', nowIso: now,
      todayHours: [{ hour: 8, grossCents: 1000, successes: 2, feeCents: 10 }, { hour: 9, grossCents: 500, successes: 1, feeCents: 5 }],
      beforeHours: lastMondayHours, prevLastDayHours: lastMondayHours, todayRows: [],
      currRows: [row('2026-11-30', 'nets_qr', 1500, 3, 0, 15)], prevRows: lastMondayRows, prevFullRows: lastMondayRows,
    })
    // Last Monday to 9:30 am = $10 + half of $10 = $15, the same as today so far: no change, not "▼ 75%".
    expect(m.compare.tiles.sales).toMatchObject({ cents: 1500, change: { text: 'No change' } })
    expect(m.compare.tiles.fees.change.text).toBe('No change')
    const mon = m.compare.bars.find((b) => b.label === 'Mon')
    expect(mon.tip).toContain('so far')
    expect(mon.tip).not.toMatch(/[▲▼]/)
  })

  it('does the same for the month when last month has the same day', () => {
    const m = buildOverviewModel({
      period: 'month', nowIso: now, todayHours: [{ hour: 9, grossCents: 1000, successes: 2, feeCents: 10 }], beforeHours: [],
      prevLastDayHours: [{ hour: 9, grossCents: 1000, successes: 2, feeCents: 10 }, { hour: 15, grossCents: 9000, successes: 9, feeCents: 90 }],
      todayRows: [],
      currRows: [row('2026-11-01', 'nets_qr', 5000, 5), row('2026-11-30', 'nets_qr', 500, 1)],
      prevRows: [row('2026-10-01', 'nets_qr', 5000, 5), row('2026-10-30', 'nets_qr', 10000, 11)],
      prevFullRows: [row('2026-10-01', 'nets_qr', 5000, 5), row('2026-10-30', 'nets_qr', 10000, 11)],
    })
    expect(m.compare.tiles.sales).toMatchObject({ cents: 5500, change: { text: 'No change' } })
  })
})

describe('small fixes', () => {
  it('counts only the minutes so far of the current hour last week (no part-hour bias)', () => {
    // 09:30 today: last week's 9 am hour counts half.
    const m = buildOverviewModel({
      period: 'day', nowIso: '2026-11-29T01:30:00Z',
      todayHours: [{ hour: 9, grossCents: 500, successes: 1, feeCents: 5 }],
      beforeHours: [{ hour: 8, grossCents: 1000, successes: 2, feeCents: 10 }, { hour: 9, grossCents: 1000, successes: 2, feeCents: 10 }],
      todayRows: [], currRows: [], prevRows: [], prevFullRows: [],
    })
    expect(m.intake.beforeCents).toBe(1500)
  })

  it("names last month's own days in the 29-to-end week, and keeps them when this month is shorter", () => {
    const nov = buildOverviewModel({ mode: 'month', month: '2026-11', period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows: [], prevRows: [row('2026-10-31', 'card', 700)], prevFullRows: [] })
    const last = nov.compare.bars.at(-1)
    expect(last).toMatchObject({ label: '29–30', beforeCents: 700 })
    expect(last.tip).toContain('October 29–31')
    const feb = buildOverviewModel({ mode: 'month', month: '2027-02', period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows: [], prevRows: [row('2027-01-30', 'card', 900)], prevFullRows: [] })
    expect(feb.compare.bars.map((b) => b.label)).toEqual(['1–7', '8–14', '15–21', '22–28', '29–31'])
    expect(feb.compare.bars.at(-1)).toMatchObject({ thisCents: 0, beforeCents: 900 })
    expect(feb.compare.bars.at(-1).tip).toContain('February has no days 29–31')
  })
})
