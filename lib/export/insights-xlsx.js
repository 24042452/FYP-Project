// Feature: Reports & downloads | builds the Insights Excel file (ExcelJS)
import ExcelJS from 'exceljs'
import { insightsSections, TAB_SHORT } from './insights-content.js'

// Insights as an Excel workbook: "About this file", then one sheet per chart with the numbers behind it.
// Money cells hold dollars (from integer cents) with a currency format.

const CURRENCY = '"$"#,##0.00'
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4DB8' } }

/** @typedef {{business: string, outlet: string | null, period: string, generatedAt: string}} Header */

// Section: Sheet names | short, unique names Excel accepts
/** Sheet names: at most 31 characters, unique, none of : \ / ? * [ ]. @param {string} name @param {Set<string>} used */
function sheetName(name, used) {
  const clean = name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31).trim()
  let n = clean
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${clean.slice(0, 27)} (${i})`
  used.add(n.toLowerCase())
  return n
}

/**
 * @param {Record<string, any>} loaded from loadInsights
 * @param {{tabs: string[], header: Header}} p in a full report (several tabs) sheet names start with the tab
 * @returns {Promise<Buffer>}
 */
export async function buildInsightsWorkbook(loaded, { tabs, header }) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'NETS Merchant Portal (prototype)'
  const used = new Set()
  const sections = insightsSections(loaded, tabs)

  // Section: About this file sheet | business, outlet, period and a sample-data note
  const about = wb.addWorksheet(sheetName('About this file', used))
  about.columns = [{ width: 22 }, { width: 60 }]
  const lines = [
    ['Business', header.business],
    ['Outlet', header.outlet ?? 'All outlets'],
    ['Period', header.period],
    ['Generated', `${header.generatedAt} (Singapore time)`],
    ['Contains', sections.map((s) => s.title).join(', ')],
    ['Note', 'Sample figures from the Merchant Portal prototype, not a real NETS document.'],
  ]
  for (const l of lines) about.addRow(l)
  about.getColumn(1).font = { bold: true }

  // Section: One sheet per chart | blue header row, money in dollars, how-to-read note at the bottom
  const full = sections.length > 1
  for (const sec of sections) {
    for (const c of sec.charts) {
      const ws = wb.addWorksheet(sheetName(full ? `${TAB_SHORT[/** @type {keyof typeof TAB_SHORT} */ (sec.tab)]} - ${c.sheet}` : c.sheet, used))
      ws.columns = c.columns.map((col, i) => ({ header: col.header, key: `c${i}`, width: i === 0 ? 30 : Math.max(14, col.header.length + 4), style: col.money ? { numFmt: CURRENCY } : {} }))
      const head = ws.getRow(1)
      head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      head.fill = /** @type {any} */ (HEADER_FILL)
      head.alignment = { vertical: 'middle', wrapText: true }
      ws.views = [{ state: 'frozen', ySplit: 1 }]
      for (const r of c.rows) ws.addRow(r.map((v, i) => (c.columns[i]?.money && typeof v === 'number' ? v / 100 : v)))
      if (c.how) {
        ws.addRow([])
        ws.addRow([c.how]).font = { italic: true, color: { argb: 'FF5B6778' } }
      }
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
