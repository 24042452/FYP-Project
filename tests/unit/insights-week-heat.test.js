import { describe, expect, it } from 'vitest'
import { buildWeekHeat, parseWeek, weekOptions } from '../../lib/insights/week-heat.js'

// Monday 30 Nov 2026, 09:30 in Singapore.
const NOW = '2026-11-30T01:30:00Z'
const cell = (m, dow, hour) => m.grids[0].cells.find((c) => c.dow === dow && c.hour === hour)

describe('parseWeek and weekOptions', () => {
  it('takes a Monday within the last 26 weeks, else this week', () => {
    expect(parseWeek('2026-11-23', '2026-11-30')).toBe('2026-11-23')
    expect(parseWeek('2026-11-24', '2026-11-30')).toBe('2026-11-30') // a Tuesday
    expect(parseWeek('2026-12-07', '2026-11-30')).toBe('2026-11-30') // future
    expect(parseWeek('2026-04-27', '2026-11-30')).toBe('2026-11-30') // 31 weeks back
    expect(parseWeek('2026-06-08', '2026-11-30')).toBe('2026-06-08') // 25 weeks back
    expect(parseWeek(undefined, '2026-12-02')).toBe('2026-11-30')
  })

  it('lists 26 weeks, newest first', () => {
    const o = weekOptions('2026-12-02')
    expect(o).toHaveLength(26)
    expect(o.slice(0, 3)).toEqual([
      { monday: '2026-11-30', label: 'This week' },
      { monday: '2026-11-23', label: 'Last week' },
      { monday: '2026-11-16', label: 'Week of 16 Nov' },
    ])
  })
})

describe('buildWeekHeat: a live week', () => {
  const m = buildWeekHeat({ hours: [8, 9, 10], weeks: [{ monday: '2026-11-30', heat: [{ dow: 0, hour: 9, grossCents: 1860 }] }], nowIso: NOW })

  it('shows only what has happened so far: later hours today and later days are "not yet"', () => {
    expect(cell(m, 0, 9)).toMatchObject({ cents: 1860, notYet: false })
    expect(cell(m, 0, 8)).toMatchObject({ cents: 0, notYet: false, level: 0 })
    expect(cell(m, 0, 10).notYet).toBe(true)
    expect(cell(m, 1, 8).notYet).toBe(true)
    expect(cell(m, 6, 10).notYet).toBe(true)
  })

  it('names the week and each square in plain words', () => {
    expect(m.grids[0].title).toBe('This week (so far), 30 Nov – 6 Dec')
    expect(cell(m, 0, 9).tip).toBe('Mon 30 Nov, 9–10 am: $19')
    expect(cell(m, 1, 9).tip).toBe('Tue 1 Dec, 9–10 am: not yet')
    expect(cell(m, 0, 8).tip).toBe('Mon 30 Nov, 8–9 am: no sales')
  })

  it('has every square "not yet" just after midnight on a Monday', () => {
    const early = buildWeekHeat({ hours: [0, 8], weeks: [{ monday: '2026-11-30', heat: [] }], nowIso: '2026-11-29T16:10:00Z' })
    expect(early.grids[0].cells.filter((c) => !c.notYet).map((c) => `${c.dow}|${c.hour}`)).toEqual(['0|0'])
  })

  it('adds any hour that had sales to the columns', () => {
    const late = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-23', heat: [{ dow: 2, hour: 22, grossCents: 500 }] }], nowIso: NOW })
    expect(late.hours).toEqual([9, 22])
    expect(late.grids[0].title).toBe('Last week, 23 – 29 Nov')
  })
})

describe('buildWeekHeat: scale and legend', () => {
  const heat = [1000, 3000, 6000, 12000, 20000].map((c, i) => ({ dow: i, hour: 9, grossCents: c }))
  const m = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-16', heat }], nowIso: NOW })

  it('labels each shade with a dollar range an hour, darkest for the most', () => {
    expect(m.legend.map((l) => l.label)).toEqual(['No sales', 'Up to $30', '$30–$60', '$60–$120', '$120+'])
    expect(cell(m, 4, 9).level).toBe(4)
    expect(cell(m, 0, 9).level).toBe(1)
    expect(m.grids[0].title).toBe('Week of 16 Nov, 16 – 22 Nov')
  })

  it('never shows NaN for a week with no sales', () => {
    const empty = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-16', heat: [] }], nowIso: NOW })
    expect(empty.legend).toEqual([{ level: 0, label: 'No sales' }])
    expect(empty.grids[0].cells.every((c) => c.level === 0)).toBe(true)
    expect(JSON.stringify(empty)).not.toContain('NaN')
  })
})

describe('buildWeekHeat: compare with the week before', () => {
  it('compares this week so far with the week before up to the same day and minute', () => {
    const m = buildWeekHeat({
      hours: [8, 9, 10],
      weeks: [
        { monday: '2026-11-30', heat: [{ dow: 0, hour: 9, grossCents: 1000 }] },
        { monday: '2026-11-23', heat: [{ dow: 0, hour: 8, grossCents: 500 }, { dow: 0, hour: 9, grossCents: 1000 }, { dow: 0, hour: 10, grossCents: 9000 }, { dow: 3, hour: 9, grossCents: 9000 }] },
      ],
      nowIso: NOW,
    })
    expect(m.grids).toHaveLength(2)
    expect(m.grids[1].title).toBe('Week before, 23 – 29 Nov')
    expect(m.compare).toMatchObject({ thisCents: 1000, beforeCents: 1000, change: { text: 'No change' } })
    expect(m.compare.text).toBe('$10 so far vs $10 at the same point last week (No change)')
    expect(m.grids[1].cells.some((c) => c.notYet)).toBe(false)
  })

  it('compares whole weeks for a past week', () => {
    const m = buildWeekHeat({
      hours: [9],
      weeks: [{ monday: '2026-11-16', heat: [{ dow: 0, hour: 9, grossCents: 2000 }] }, { monday: '2026-11-09', heat: [{ dow: 6, hour: 9, grossCents: 1000 }] }],
      nowIso: NOW,
    })
    expect(m.compare.text).toBe('$20 vs $10 the week before (▲ 100%)')
  })

  it('titles a month average for the Reports page', () => {
    const m = buildWeekHeat({ hours: [9], weeks: [{ monday: null, heat: [{ dow: 0, hour: 9, grossCents: 1500 }] }], nowIso: NOW, mode: 'month', monthLabel: 'October' })
    expect(m.grids[0].title).toBe('Average week in October')
    expect(m.grids[0].cells.some((c) => c.notYet)).toBe(false)
    expect(cell(m, 0, 9).tip).toBe('Mon, 9–10 am: $15 on average')
  })
})

describe('buildWeekHeat: only a few hours with sales', () => {
  it('makes the busiest hour the darkest even with one or a few hours of sales', () => {
    const one = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-30', heat: [{ dow: 0, hour: 9, grossCents: 6000 }] }], nowIso: '2026-11-30T04:30:00Z' })
    expect(one.grids[0].cells.find((c) => c.dow === 0 && c.hour === 9).level).toBe(4)
    expect(one.legend.map((l) => l.label)).toEqual(['No sales', 'Up to $15', '$15–$30', '$30–$45', '$45+'])
    const equal = buildWeekHeat({ hours: [9, 10], weeks: [{ monday: '2026-11-30', heat: [{ dow: 0, hour: 9, grossCents: 2000 }, { dow: 0, hour: 10, grossCents: 2000 }] }], nowIso: '2026-11-30T04:30:00Z' })
    expect(equal.grids[0].cells.filter((c) => c.cents > 0).every((c) => c.level === 4)).toBe(true)
  })
})

describe('small fixes', () => {
  it('rejects dates that do not exist', () => {
    expect(parseWeek('2027-02-29', '2027-03-10')).toBe('2027-03-08')
    expect(parseWeek('2026-11-31', '2026-12-02')).toBe('2026-11-30')
  })

  it('says whether any square is "not yet", so past weeks and month averages leave it out', () => {
    const live = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-30', heat: [] }], nowIso: NOW })
    expect(live.anyNotYet).toBe(true)
    const past = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-16', heat: [] }], nowIso: NOW })
    expect(past.anyNotYet).toBe(false)
    const month = buildWeekHeat({ hours: [9], weeks: [{ monday: null, heat: [] }], nowIso: NOW, mode: 'month', monthLabel: 'October' })
    expect(month).toMatchObject({ anyNotYet: false, mode: 'month' })
  })
})
