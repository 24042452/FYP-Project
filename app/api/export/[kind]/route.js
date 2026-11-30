// Feature: Reports & downloads | Excel and PDF downloads (check-up, payments, Insights)
import { getCurrentMerchant } from '@/lib/data/merchant'
import { canOpen } from '@/lib/access/rules'
import { listTransactionsForExport } from '@/lib/data/transactions'
import { loadReconExport } from '@/lib/recon/run'
import { listRefunds } from '@/lib/data/refunds'
import { refundsRange } from '@/lib/disputes/view'
import { buildReconWorkbook, buildRefundsWorkbook, buildTransactionsWorkbook } from '@/lib/export/xlsx'
import { renderReconPdf } from '@/lib/export/pdf'
import { addDays, addMonths, monthStart, sgtDate } from '@/lib/dates'
import { isValidDate } from '@/lib/transactions/params'
import { redirect } from 'next/navigation'
import { getSelectedOutlet } from '@/lib/outlets/server'
import { TABS, loadInsights, parseTab } from '@/lib/insights/load'
import { parsePeriod } from '@/lib/insights/periods'
import { parseRange } from '@/lib/insights/model'
import { insightsFileName, periodText } from '@/lib/export/insights-content'
import { buildInsightsWorkbook } from '@/lib/export/insights-xlsx'
import { renderInsightsPdf } from '@/lib/export/insights-pdf'
import { formatWhen } from '@/lib/transactions/format'
import { FIRST_REPORT_MONTH } from '@/lib/reports/months'

export const runtime = 'nodejs'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const MAX_DAYS = 93

// Section: File and error answers
const noStore = { 'Cache-Control': 'private, no-store' }
const fail = (/** @type {number} */ status, /** @type {string} */ text) => new Response(text, { status, headers: noStore })

function file(/** @type {Buffer} */ body, /** @type {string} */ type, /** @type {string} */ name) {
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"`, ...noStore },
  })
}

/**
 * Excel and PDF downloads. The merchant comes only from the session; ids in the address are looked up
 * for that merchant, so another merchant's check-up is simply "not found".
 */
export async function GET(request, { params }) {
  const merchant = await getCurrentMerchant()
  const { kind } = await params
  const sp = new URL(request.url).searchParams
  const format = sp.get('format') ?? 'xlsx'
  const today = sgtDate(new Date().toISOString())

  // Section: Check-up download | Excel or PDF of one check-up
  if (kind === 'recon') {
    if (!canOpen(merchant, '/reconciliation')) return fail(403, 'Not available for your login')
    if (format !== 'xlsx' && format !== 'pdf') return fail(400, 'Unknown format')
    const run = await loadReconExport(merchant.id, merchant.tradingName, sp.get('run') ?? '', today)
    if (!run) return fail(404, 'Not found')
    const name = `check-up-${run.period.slice(0, 7)}`
    if (format === 'pdf') return file(await renderReconPdf(run), 'application/pdf', `${name}.pdf`)
    return file(await buildReconWorkbook(run), XLSX, `${name}.xlsx`)
  }

  // Section: Payments download | Excel, at most 93 days
  if (kind === 'transactions') {
    if (format !== 'xlsx') return fail(400, 'Unknown format')
    const from = sp.get('from')
    const to = sp.get('to')
    if (!isValidDate(from) || !isValidDate(to) || from > to) return fail(400, 'Please give a valid from and to date.')
    if (to > addDays(from, MAX_DAYS - 1)) return fail(400, `Please pick at most ${MAX_DAYS} days.`)
    const rows = await listTransactionsForExport(merchant.id, from, to, merchant.outletId)
    return file(await buildTransactionsWorkbook(rows), XLSX, `payments-${from}-to-${to}.xlsx`)
  }

  // Section: Refunds download | Excel
  if (kind === 'refunds') {
    if (!canOpen(merchant, '/disputes')) return fail(403, 'Not available for your login')
    if (format !== 'xlsx') return fail(400, 'Unknown format')
    const rows = await listRefunds(merchant.id, { ...refundsRange(today), outletId: merchant.outletId })
    return file(await buildRefundsWorkbook(rows), XLSX, `refunds-${today}.xlsx`)
  }

  // Section: Insights download | Download (one tab) and Full report, Excel or PDF
  if (kind === 'insights') {
    // The same data and rules as the Insights page (lib/insights/load.js): the merchant and outlet come from the
    // session and the outlet menu, never from the address.
    if (merchant.tier === 'hq' && !merchant.chosen) redirect('/group')
    if (format !== 'xlsx' && format !== 'pdf') return fail(400, 'Unknown format')
    // Section: Insights report for a month | from the Reports page
    // ?month=YYYY-MM: the full report for a finished calendar month, from the Reports page (whole business).
    const month = sp.get('month')
    if (month !== null) {
      if (!canOpen(merchant, '/reports')) return fail(403, 'Not available for your login')
      const lastFull = addMonths(monthStart(today), -1).slice(0, 7)
      if (!/^\d{4}-\d{2}$/.test(month) || month < FIRST_REPORT_MONTH || month > lastFull) return fail(400, 'Please pick a finished month.')
      const nowIso = new Date().toISOString()
      const loaded = await loadInsights({ merchant, outletId: null, tab: 'all', period: 'month', range: '3m', nowIso, month })
      const tabs = TABS.filter((t) => t !== 'outlets' || loaded.showOutlets)
      const header = { business: merchant.tradingName, outlet: null, period: periodText({ scope: 'full', tab: 'overview', period: 'month', range: '3m', today, month }), generatedAt: formatWhen(nowIso) }
      const name = insightsFileName({ scope: 'full', tab: 'overview', period: 'month', range: '3m', today, month })
      if (format === 'pdf') return file(await renderInsightsPdf(loaded, { tabs, header, full: true }), 'application/pdf', `${name}.pdf`)
      return file(await buildInsightsWorkbook(loaded, { tabs, header }), XLSX, `${name}.xlsx`)
    }
    // Section: Insights download from the Insights page | follows the tab, period, range, outlet and week on screen
    const scope = sp.get('scope') === 'full' ? 'full' : 'tab'
    const tab = parseTab(sp.get('tab'))
    const period = parsePeriod(sp.get('period'))
    const range = parseRange(sp.get('range'))
    const { selected } = await getSelectedOutlet(merchant)
    const nowIso = new Date().toISOString()
    const loaded = await loadInsights({
      merchant, outletId: selected?.id ?? null, tab: scope === 'full' ? 'all' : tab, period, range, nowIso,
      week: sp.get('week'), compare: sp.get('compare') === '1',
    })
    if (scope === 'tab' && tab === 'outlets' && !loaded.showOutlets) return fail(400, 'Not available: Outlets needs several outlets and "All outlets".')
    const tabs = scope === 'full' ? TABS.filter((t) => t !== 'outlets' || loaded.showOutlets) : [tab]
    const header = {
      business: merchant.tradingName,
      outlet: selected?.name ?? null,
      period: periodText({ scope, tab, period, range, today }),
      generatedAt: formatWhen(nowIso),
    }
    const name = insightsFileName({ scope, tab, period, range, today })
    if (format === 'pdf') return file(await renderInsightsPdf(loaded, { tabs, header, full: scope === 'full' }), 'application/pdf', `${name}.pdf`)
    return file(await buildInsightsWorkbook(loaded, { tabs, header }), XLSX, `${name}.xlsx`)
  }

  return fail(404, 'Not found')
}
