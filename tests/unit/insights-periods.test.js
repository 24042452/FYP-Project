import { describe, expect, it } from 'vitest'
import { overviewWindow, parsePeriod, pctChange } from '../../lib/insights/periods.js'

describe('parsePeriod', () => {
  it('defaults to day', () => {
    expect(parsePeriod('week')).toBe('week')
    expect(parsePeriod('month')).toBe('month')
    expect(parsePeriod('year')).toBe('day')
    expect(parsePeriod(undefined)).toBe('day')
  })
})

describe('overviewWindow', () => {
  it('compares the month so far with the same day numbers last month, capped at its last day', () => {
    const w = overviewWindow('month', '2026-03-31T04:00:00Z')
    expect(w.curr).toEqual({ from: '2026-03-01', to: '2026-03-31' })
    expect(w.prev).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(w.prevFull).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(w.labels).toEqual({ this: 'March', before: 'February' })
  })

  it('compares part of a month with the same days, and charts the whole previous month', () => {
    const w = overviewWindow('month', '2026-11-10T04:00:00Z')
    expect(w.prev).toEqual({ from: '2026-10-01', to: '2026-10-10' })
    expect(w.prevFull).toEqual({ from: '2026-10-01', to: '2026-10-31' })
  })

  it('compares Monday to today with the same days last week', () => {
    const w = overviewWindow('week', '2026-11-29T04:00:00Z') // Sunday
    expect(w.curr).toEqual({ from: '2026-11-23', to: '2026-11-29' })
    expect(w.prev).toEqual({ from: '2026-11-16', to: '2026-11-22' })
    expect(w.labels).toEqual({ this: 'This week', before: 'Last week' })
  })

  it('uses the Singapore date and hour just after midnight', () => {
    const w = overviewWindow('day', '2026-11-29T16:30:00Z') // 00:30 on Mon 30 Nov in Singapore
    expect(w.today).toBe('2026-11-30')
    expect(w.hour).toBe(0)
    expect(w.curr).toEqual({ from: '2026-11-30', to: '2026-11-30' })
    expect(w.prev).toEqual({ from: '2026-11-23', to: '2026-11-23' })
    expect(w.labels).toEqual({ this: 'Today', before: 'Last Monday' })
  })
})

describe('pctChange', () => {
  it('never shows Infinity or NaN when there is nothing before', () => {
    expect(pctChange(0, 0)).toEqual({ pct: null, text: 'No change', dir: 'flat' })
    expect(pctChange(500, 0)).toEqual({ pct: null, text: 'New', dir: 'new' })
  })

  it('rounds to one decimal and drops a trailing .0', () => {
    expect(pctChange(112, 100)).toEqual({ pct: 12, text: '▲ 12%', dir: 'up' })
    expect(pctChange(90, 100)).toEqual({ pct: -10, text: '▼ 10%', dir: 'down' })
    expect(pctChange(1125, 1000).text).toBe('▲ 12.5%')
    expect(pctChange(100, 100)).toEqual({ pct: 0, text: 'No change', dir: 'flat' })
  })
})
