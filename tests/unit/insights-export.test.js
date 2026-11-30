import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { insightsFileName, insightsSections, periodText } from '../../lib/export/insights-content.js'
import { buildInsightsWorkbook } from '../../lib/export/insights-xlsx.js'
import { pdfSafe, renderInsightsPdf } from '../../lib/export/insights-pdf.jsx'
import { buildOverviewModel } from '../../lib/insights/overview.js'
import { buildWeekHeat } from '../../lib/insights/week-heat.js'

const row = (day, channel, cents, txn = 1) => ({ day, channel, grossCents: cents, txnCount: txn, failedCount: 0, feeCents: Math.round(cents / 100) })
const NOW = '2026-11-29T07:30:00Z'
const overview = buildOverviewModel({
  period: 'day', nowIso: NOW,
  todayHours: [{ hour: 10, grossCents: 5000, successes: 2, feeCents: 50 }],
  beforeHours: [{ hour: 10, grossCents: 4000, successes: 2, feeCents: 40 }],
  todayRows: [row('2026-11-29', 'nets_qr', 3000), row('2026-11-29', 'card', 2000)],
  currRows: [row('2026-11-29', 'nets_qr', 3000)], prevRows: [], prevFullRows: [],
})
const loaded = {
  tab: 'overview', period: 'day', range: '3m', month: null, showOutlets: false, overview,
  suggestions: [{ id: 'best_day', tab: 'patterns', title: 'Saturdays are your best day', text: 'Plan staff.', weight: 20 }],
}
const header = { business: 'Ah Hock Chicken Rice', outlet: null, period: 'Today, Sun 29 Nov 2026', generatedAt: '29 Nov 2026, 3:30 pm' }

describe('insightsFileName', () => {
  it('names a tab file after the tab and what is on screen', () => {
    expect(insightsFileName({ scope: 'tab', tab: 'overview', period: 'day', range: '3m', today: '2026-11-29' })).toBe('insights-overview-2026-11-29')
    expect(insightsFileName({ scope: 'tab', tab: 'overview', period: 'week', range: '3m', today: '2026-11-29' })).toBe('insights-overview-week-2026-11-23')
    expect(insightsFileName({ scope: 'tab', tab: 'overview', period: 'month', range: '3m', today: '2026-11-29' })).toBe('insights-overview-2026-11')
    expect(insightsFileName({ scope: 'tab', tab: 'patterns', period: 'day', range: '3m', today: '2026-11-29' })).toBe('insights-patterns-2026-08-30-to-2026-11-28')
  })

  it('names the full report after the period, or the month for Reports', () => {
    expect(insightsFileName({ scope: 'full', tab: 'overview', period: 'week', range: '3m', today: '2026-11-29' })).toBe('insights-report-week-2026-11-23')
    expect(insightsFileName({ scope: 'full', tab: 'overview', period: 'day', range: '3m', today: '2026-11-29', month: '2026-10' })).toBe('insights-report-2026-10')
  })
})

describe('Overview downloads', () => {
  it('has a section with "Money in today", "Compared with before" and the suggestions', () => {
    const [sec] = insightsSections(loaded, ['overview'])
    expect(sec.charts.map((c) => c.sheet)).toEqual(['Money in today', 'Compared with before', 'Suggestions'])
  })

  it('builds an Excel file with an "About this file" sheet first', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await buildInsightsWorkbook(loaded, { tabs: ['overview'], header }))
    expect(wb.worksheets.map((w) => w.name)).toEqual(['About this file', 'Money in today', 'Compared with before', 'Suggestions'])
    const about = wb.getWorksheet('About this file')
    expect(JSON.stringify(about.getSheetValues())).toContain('Ah Hock Chicken Rice')
    const mix = wb.getWorksheet('Money in today')
    expect(JSON.stringify(mix.getSheetValues())).toContain('NETS QR')
  })

  it('renders a PDF', async () => {
    const pdf = await renderInsightsPdf(loaded, { tabs: ['overview'], header })
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  })
})

describe('periodText', () => {
  it('says what period a file covers, in words', () => {
    expect(periodText({ scope: 'tab', tab: 'overview', period: 'day', range: '3m', today: '2026-11-29' })).toBe('Today, 29 Nov 2026')
    expect(periodText({ scope: 'tab', tab: 'overview', period: 'week', range: '3m', today: '2026-11-29' })).toBe('This week, 23 Nov to 29 Nov 2026')
    expect(periodText({ scope: 'tab', tab: 'overview', period: 'month', range: '3m', today: '2026-11-29' })).toBe('November 2026 so far')
    expect(periodText({ scope: 'tab', tab: 'patterns', period: 'day', range: '4w', today: '2026-11-29' })).toBe('Last 4 weeks, 1 Nov to 28 Nov 2026')
    expect(periodText({ scope: 'full', tab: 'overview', period: 'day', range: '3m', today: '2026-11-29' })).toBe('Today, 29 Nov 2026 · Last 3 months, 30 Aug to 28 Nov 2026')
    expect(periodText({ scope: 'full', tab: 'overview', period: 'day', range: '3m', today: '2026-11-29', month: '2026-10' })).toBe('October 2026')
  })
})

describe('pdfSafe', () => {
  it('swaps characters the PDF font cannot draw', () => {
    expect(pdfSafe('▲ 8.7% vs last Sunday')).toBe('+8.7% vs last Sunday')
    expect(pdfSafe('Sales: $1 (▼ 2.3%).')).toBe('Sales: $1 (-2.3%).')
    expect(pdfSafe('12–1 pm · $5')).toBe('12–1 pm · $5')
  })
})

describe('Overview "how" line', () => {
  it('starts with a capital letter', () => {
    const [sec] = insightsSections(loaded, ['overview'])
    expect(sec.charts[1].how).toMatch(/^Each hour today/)
  })
})

describe('full report', () => {
  const pat = { findings: [], heat: { hours: [12], cells: [] }, weekHeat: { hours: [12], grids: [{ title: 'This week (so far), 30 Nov – 6 Dec', cells: [] }], legend: [{ level: 0, label: 'No sales' }], compare: null }, trend: { say: '', bars: [] }, estimate: null, avgSpend: { say: '', bars: [] }, days: { say: '', bars: [] }, hours: { say: '', bars: [] } }
  const pay = { mix: [], say: '', overTime: { weeks: [], series: [] }, avgSpend: [], failed: { rate: 0, count: 0, byChannel: [], reasons: [] }, fees: [], refunds: { count: 0, cents: 0, change: { text: 'No change' } } }
  const all = { ...loaded, tab: 'all', patterns: pat, payments: pay }

  it('groups every tab\'s sheets in order, starting each name with the tab', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await buildInsightsWorkbook(all, { tabs: ['overview', 'patterns', 'payments', 'outlets'], header }))
    const names = wb.worksheets.map((w) => w.name)
    expect(names[0]).toBe('About this file')
    expect(names[1]).toBe('Overview - Money in today')
    expect(names.findIndex((n) => n.startsWith('Patterns'))).toBeGreaterThan(names.findIndex((n) => n.startsWith('Overview')))
    expect(names.some((n) => n.startsWith('Payments'))).toBe(true)
    expect(names.some((n) => n.startsWith('Outlets'))).toBe(false) // no outlets model loaded
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length)
    expect(names.every((n) => n.length <= 31)).toBe(true)
  })

  it('shows "The month at a glance" instead of today for a finished month', async () => {
    const monthOverview = buildOverviewModel({ mode: 'month', month: '2026-10', period: 'month', todayHours: [], beforeHours: [], todayRows: [], currRows: [row('2026-10-05', 'card', 1000)], prevRows: [], prevFullRows: [] })
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await buildInsightsWorkbook({ ...all, month: '2026-10', overview: monthOverview }, { tabs: ['overview', 'patterns'], header }))
    const names = wb.worksheets.map((w) => w.name)
    expect(names).toContain('Overview - Month at a glance')
    expect(names.some((n) => n.includes('Money in today'))).toBe(false)
  })

  it('renders a full PDF with a cover and a summary', async () => {
    const pdf = await renderInsightsPdf(all, { tabs: ['overview', 'patterns', 'payments'], header, full: true })
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
    expect(pdf.length).toBeGreaterThan(3000)
  })
})

describe('full report suggestions', () => {
  it("uses the Overview's own top 3 (3 months) in the Overview section, and the range's in the others", () => {
    const two = {
      ...loaded,
      suggestions: [{ id: 'best_day', tab: 'patterns', title: 'From the range', text: '', weight: 20 }],
      overviewSuggestions: [{ id: 'quiet_time', tab: 'patterns', title: 'From 3 months', text: '', weight: 50 }],
    }
    const [ov] = insightsSections(two, ['overview'])
    expect(JSON.stringify(ov.charts.at(-1).rows)).toContain('From 3 months')
  })
})

describe('full report sheet names', () => {
  it('fits every name in Excel\'s 31 characters without cutting a word', async () => {
    const pat = { findings: [], heat: { hours: [12], cells: [] }, weekHeat: { hours: [12], grids: [{ title: 'This week (so far), 30 Nov – 6 Dec', cells: [] }], legend: [{ level: 0, label: 'No sales' }], compare: null }, trend: { say: '', bars: [] }, estimate: null, avgSpend: { say: '', bars: [] }, days: { say: '', bars: [] }, hours: { say: '', bars: [] } }
    const pay = { mix: [], say: '', overTime: { weeks: [], series: [] }, avgSpend: [], failed: { rate: 0, count: 0, byChannel: [], reasons: [] }, fees: [], refunds: { count: 0, cents: 0, change: { text: 'No change' } } }
    const outs = { say: '', rows: [], lines: { weeks: [], series: [] }, mix: [] }
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await buildInsightsWorkbook({ ...loaded, patterns: pat, payments: pay, outlets: outs }, { tabs: ['overview', 'patterns', 'payments', 'outlets'], header }))
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'About this file',
      'Overview - Money in today', 'Overview - Compared with before', 'Overview - Suggestions',
      'Patterns - What we noticed', 'Patterns - Sales by hour', 'Patterns - Sales by month', 'Patterns - Average spend',
      'Patterns - Best days', 'Patterns - Busiest hours', 'Patterns - Suggestions',
      'Payments - How customers pay', 'Payments - Types by week', 'Payments - Spend by type', 'Payments - Failed payments',
      'Payments - Why payments failed', 'Payments - NETS fees', 'Payments - Refunds', 'Payments - Suggestions',
      'Outlets - Comparison', 'Outlets - Sales by week', 'Outlets - Payment mix', 'Outlets - Suggestions',
    ])
  })
})

describe('Sales by hour in downloads', () => {
  const weekHeat = buildWeekHeat({
    hours: [9, 10],
    weeks: [
      { monday: '2026-11-30', heat: [{ dow: 0, hour: 9, grossCents: 1860 }] },
      { monday: '2026-11-23', heat: [{ dow: 3, hour: 10, grossCents: 900 }] },
    ],
    nowIso: '2026-11-30T01:30:00Z',
  })
  const pat = { findings: [], heat: { hours: [9, 10], cells: [] }, weekHeat, trend: { say: '', bars: [] }, estimate: null, avgSpend: { say: '', bars: [] }, days: { say: '', bars: [] }, hours: { say: '', bars: [] } }

  it('writes the chosen week with real figures and "Not yet", and the week before when comparing', () => {
    const [sec] = insightsSections({ ...loaded, patterns: pat }, ['patterns'])
    const busy = sec.charts.find((c) => c.sheet === 'Sales by hour')
    expect(busy.title).toBe('Sales by hour · This week (so far), 30 Nov – 6 Dec')
    expect(busy.rows[0]).toEqual(['Mon 30 Nov', 1860, 'Not yet'])
    expect(busy.rows[1]).toEqual(['Tue 1 Dec', 'Not yet', 'Not yet'])
    const before = sec.charts.find((c) => c.sheet === 'Week before')
    expect(before.title).toBe('Sales by hour · Week before, 23 – 29 Nov')
    expect(before.rows[3]).toEqual(['Thu 26 Nov', 0, 900])
    expect(busy.how).toContain('Up to $')
    expect(busy.how).toContain('Not yet')
  })
})

describe('Sales by hour export wording', () => {
  it('leaves "Not yet" out for a past week, and says "average" for a month', () => {
    const past = buildWeekHeat({ hours: [9], weeks: [{ monday: '2026-11-16', heat: [{ dow: 0, hour: 9, grossCents: 500 }] }], nowIso: '2026-11-30T01:30:00Z' })
    const month = buildWeekHeat({ hours: [9], weeks: [{ monday: null, heat: [{ dow: 0, hour: 9, grossCents: 500 }] }], nowIso: '2026-11-30T01:30:00Z', mode: 'month', monthLabel: 'October' })
    const pat = (wh) => ({ findings: [], heat: { hours: [9], cells: [] }, weekHeat: wh, trend: { say: '', bars: [] }, estimate: null, avgSpend: { say: '', bars: [] }, days: { say: '', bars: [] }, hours: { say: '', bars: [] } })
    const [a] = insightsSections({ ...loaded, patterns: pat(past) }, ['patterns'])
    expect(a.charts.find((c) => c.sheet === 'Sales by hour').how).not.toContain('Not yet')
    const [b] = insightsSections({ ...loaded, patterns: pat(month) }, ['patterns'])
    expect(b.charts.find((c) => c.sheet === 'Sales by hour').how).toMatch(/^Each cell is the average sales in that hour on that weekday/)
  })
})
