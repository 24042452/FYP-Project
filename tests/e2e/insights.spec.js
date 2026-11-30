import { test, expect } from '@playwright/test'
import { DEMO_PASSWORD, loginWithForm, outletIdOf } from './helpers.js'

test('TC-INS-01: Sales patterns shows findings and the charts, and the range can be changed', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/insights?tab=patterns')
  await expect(page.getByRole('heading', { name: 'Insights', level: 1 })).toBeVisible()

  const findings = page.getByTestId('insight-findings')
  await expect(findings.getByText(/best days?$/).first()).toBeVisible()
  await expect(findings.getByText(/is your rush/)).toBeVisible()
  for (const id of ['chart-months', 'chart-days', 'chart-hours', 'chart-avg-spend']) await expect(page.getByTestId(id).locator('svg').first()).toBeVisible()
  const grid = page.getByTestId('heat-grid')
  for (const d of ['Mon', 'Sun']) await expect(grid.getByRole('rowheader', { name: d })).toBeVisible()
  await grid.getByRole('button').first().click()
  await expect(grid.getByText(/^Mon \d+ \w+, .+: (\$[\d,]+|no sales|not yet)$/)).toBeVisible()
  await expect(page.getByText(/Dashed bar: estimate for/)).toBeVisible()
  // One stall: no outlet comparison.
  await expect(page.getByRole('heading', { name: /Sales by outlet/ })).toHaveCount(0)

  const range = page.getByRole('navigation', { name: 'Time range' })
  await range.getByRole('link', { name: /4 weeks/ }).click()
  await page.waitForURL('**/insights?tab=patterns&range=4w')
  await expect(range.getByRole('link', { name: /4 weeks/ })).toHaveAttribute('aria-current', 'true')
})

test('TC-INS-02: a business with several outlets compares them on the Outlets tab', async ({ page }) => {
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights')
  await page.getByRole('navigation', { name: 'Insights sections' }).getByRole('link', { name: 'Outlets' }).click()
  await page.waitForURL('**/insights?tab=outlets')
  const table = page.getByTestId('outlet-table')
  await expect(table.getByTestId('outlet-row')).toHaveCount(3)
  for (const name of ['Online store', 'Bedok Mall #B1-30', 'Tampines Mall #02-15']) await expect(table.getByText(name).first()).toBeVisible()
  await expect(table.getByText('Top outlet')).toBeVisible()
  await expect(table.getByText(/% of sales/).first()).toBeVisible()
  const legend = page.getByTestId('outlet-legend')
  await expect(legend).toContainText('Online store')
  await expect(page.getByTestId('chart-outlet-lines').locator('svg').first()).toBeVisible()
  await expect(page.getByTestId('outlet-mix')).toBeVisible()
  // Sales patterns no longer repeats the outlet comparison.
  await page.goto('/insights?tab=patterns')
  await expect(page.getByRole('heading', { name: /Sales by outlet/ })).toHaveCount(0)
})

test('TC-INS-03: an outlet manager sees Insights for their own outlet only', async ({ page }) => {
  await loginWithForm(page, 'kopi.bedok@demo.local')
  await page.goto('/insights')
  await expect(page.getByText(/Analytics · Bedok North #01-30/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /Sales by outlet/ })).toHaveCount(0)
})

test('TC-INS-04: Overview shows money in today and compares today, this week and this month', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/insights')
  const tabs = page.getByRole('navigation', { name: 'Insights sections' })
  for (const name of ['Overview', 'Sales patterns', 'Payments']) await expect(tabs.getByRole('link', { name })).toBeVisible()
  await expect(tabs.getByRole('link', { name: 'Outlets' })).toHaveCount(0) // one stall
  await expect(tabs.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')

  await expect(page.getByRole('heading', { name: 'Money in today' })).toBeVisible()
  await expect(page.getByTestId('intake-amount')).toHaveText(/^\$[\d,]+\.\d{2}$/)
  const legend = page.getByTestId('compare-legend')
  await expect(legend).toContainText('Today')
  await expect(legend).toContainText(/Last \w+day/)

  const by = page.getByRole('navigation', { name: 'Compare by' })
  await by.getByRole('link', { name: 'Week' }).click()
  await page.waitForURL('**/insights?period=week')
  await expect(page.getByTestId('compare-legend')).toContainText('This week')
  const chart = page.getByTestId('chart-compare')
  await expect(chart.getByText('Mon', { exact: true })).toBeVisible()
  await expect(chart.getByText('Sun', { exact: true })).toBeVisible()

  await by.getByRole('link', { name: 'Month' }).click()
  await page.waitForURL('**/insights?period=month')
  await expect(page.getByTestId('chart-compare').getByText('1–7', { exact: true })).toBeVisible()
  await expect(page.getByTestId('compare-tiles')).toContainText('Average spend')
})

test('TC-INS-05: Outlets is only for a business with several outlets', async ({ page }) => {
  await loginWithForm(page, 'kopi.bedok@demo.local')
  await page.goto('/insights?tab=outlets')
  await expect(page.getByRole('navigation', { name: 'Insights sections' }).getByRole('link', { name: 'Outlets' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Money in today' })).toBeVisible()

  await page.context().clearCookies()
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights')
  await expect(page.getByRole('navigation', { name: 'Insights sections' }).getByRole('link', { name: 'Outlets' })).toBeVisible()
})

test('TC-INS-06: Payments shows how customers pay over time and links to the failed payments', async ({ page }) => {
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights?tab=payments')
  await expect(page.getByRole('heading', { name: /How customers pay/ }).first()).toBeVisible()
  const legend = page.getByTestId('mix-legend')
  for (const name of ['NETS QR', 'Cards']) await expect(legend.getByText(name, { exact: true })).toBeVisible()
  await expect(page.getByTestId('chart-mix-weeks').locator('svg').first()).toBeVisible()
  await expect(page.getByTestId('fee-rows')).toContainText('% of sales')
  await expect(page.getByRole('heading', { name: 'Refunds' })).toBeVisible()
  await page.getByRole('link', { name: 'See failed payments' }).click()
  await page.waitForURL('**/transactions?status=failed')
})

test('TC-INS-07: each tab downloads as Excel and PDF, named after what is on screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'downloads checked on desktop')
  await loginWithForm(page, 'retail@demo.local')
  for (const [path, re] of [
    ['/insights?period=week', /^insights-overview-week-\d{4}-\d{2}-\d{2}\.(xlsx|pdf)$/],
    ['/insights?tab=patterns', /^insights-patterns-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.(xlsx|pdf)$/],
    ['/insights?tab=payments&range=4w', /^insights-payments-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.(xlsx|pdf)$/],
    ['/insights?tab=outlets', /^insights-outlets-.+\.(xlsx|pdf)$/],
  ]) {
    await page.goto(path)
    for (const [choice, ext] of [['Excel', '.xlsx'], ['PDF', '.pdf']]) {
      await page.getByRole('button', { name: 'Download' }).click()
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: new RegExp(choice) }).click()])
      expect(file.suggestedFilename()).toMatch(re)
      expect(file.suggestedFilename().endsWith(ext)).toBe(true)
    }
  }
})

test('TC-INS-07b: the download route keeps to the same rules as the page', async ({ page }) => {
  await loginWithForm(page, 'kopi.bedok@demo.local')
  const res = await page.request.get('/api/export/insights?scope=tab&tab=outlets&format=xlsx')
  expect(res.status()).toBe(400)
  await page.context().clearCookies()
  // Head office lands on the group overview and has not picked a franchisee yet.
  await page.goto('/login')
  await page.getByLabel('Email').fill('kopi.hq@demo.local')
  await page.getByLabel('Password').fill(DEMO_PASSWORD())
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/group')
  const hq = await page.request.get('/api/export/insights?scope=tab&tab=overview&format=xlsx', { maxRedirects: 0 })
  expect(hq.status()).toBeGreaterThanOrEqual(300)
  expect(hq.status()).toBeLessThan(400)
  expect(hq.headers()['location']).toContain('/group')
})

test('TC-INS-08: the full report downloads from Insights and, per month, from Reports', async ({ page, isMobile }) => {
  test.skip(isMobile, 'downloads checked on desktop')
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights?period=month')
  await page.getByRole('button', { name: 'Full report' }).click()
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /PDF/ }).click()])
  expect(pdf.suggestedFilename()).toMatch(/^insights-report-\d{4}-\d{2}\.pdf$/)

  await page.goto('/reports')
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3 }) }).first()
  const link = row.getByRole('link', { name: 'Insights report (PDF)' })
  const month = (await link.getAttribute('href'))?.match(/month=(\d{4}-\d{2})/)?.[1]
  expect(month).toBeTruthy()
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
  expect(file.suggestedFilename()).toBe(`insights-report-${month}.pdf`)
  await expect(row.getByRole('link', { name: 'Insights report (Excel)' })).toBeVisible()
})

test('TC-INS-08b: the monthly report is for whole-business logins only', async ({ page }) => {
  await loginWithForm(page, 'kopi.bedok@demo.local')
  const res = await page.request.get('/api/export/insights?scope=full&month=2026-10&format=pdf')
  expect(res.status()).toBe(403)
  await page.context().clearCookies()
  await loginWithForm(page, 'retail@demo.local')
  expect((await page.request.get('/api/export/insights?scope=full&month=2031-01&format=pdf')).status()).toBe(400)
})

test('TC-INS-09: the heat map is one stop for the keyboard, moved with the arrow keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard checked on desktop')
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/insights?tab=patterns')
  const grid = page.getByTestId('heat-grid')
  await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1)
  await grid.locator('button[tabindex="0"]').focus()
  await expect(grid.getByText(/^Mon /)).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(grid.getByText(/^Tue /)).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(grid.locator('button[tabindex="0"]')).toBeFocused()
  // The comparison chart's drawing is hidden from screen readers, which read its list instead (like the other charts).
  await page.goto('/insights')
  await expect(page.getByTestId('chart-compare').locator('[aria-hidden="true"] svg').first()).toBeAttached()
})

test("TC-INS-10: a download ignores an outlet cookie that belongs to another business", async ({ page, context, baseURL }) => {
  const foreign = await outletIdOf('kopi.east@demo.local')
  await loginWithForm(page, 'retail@demo.local')
  await context.addCookies([{ name: 'portal_outlet', value: foreign, url: baseURL }])
  const res = await page.request.get('/api/export/insights?scope=tab&tab=overview&format=xlsx')
  expect(res.status()).toBe(200)
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await res.body())
  const about = JSON.stringify(wb.getWorksheet('About this file').getSheetValues())
  expect(about).toContain('Tan & Sons')
  expect(about).toContain('All outlets')
  expect(about).not.toMatch(/Kopi|KC East/)
})

test('TC-INS-11: Sales by hour shows a real week, live, with a dollar legend, a week picker and a compare mode', async ({ page }) => {
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights?tab=patterns')
  const panel = page.getByTestId('week-heat')
  await expect(panel.getByRole('heading', { name: /^Sales by hour/ })).toBeVisible()
  await expect(panel.getByText(/^This week \(so far\), /)).toBeVisible()
  const legend = panel.getByTestId('heat-legend')
  await expect(legend).toContainText('No sales')
  await expect(legend).toContainText('an hour')

  // Last week has sales every day whatever day the test runs, and nothing in it is "not yet".
  await panel.getByRole('link', { name: 'Last week' }).click()
  await page.waitForURL(/week=\d{4}-\d{2}-\d{2}/)
  const last = page.getByTestId('week-heat')
  await expect(last.getByText(/^Last week, /)).toBeVisible()
  await expect(last.getByTestId('heat-legend')).toContainText(/Up to \$\d+/)
  await expect(last.getByTestId('heat-legend')).not.toContainText('Not yet')
  await expect(last.getByText(/grey stripes/)).toHaveCount(0)

  await last.getByRole('link', { name: /Compare with the week before/ }).click()
  await page.waitForURL(/compare=1/)
  const box = page.getByTestId('week-heat')
  await expect(box.getByRole('link', { name: /Compare with the week before \(on\)/ })).toBeVisible()
  await expect(box.getByTestId('heat-compare')).toContainText(/the week before \((▲|▼|No change|New)/)
  const grids = box.locator('[data-testid="heat-grid"]:visible')
  if ((page.viewportSize()?.width ?? 1280) >= 1024) {
    await expect(grids).toHaveCount(2)
  } else {
    await expect(grids).toHaveCount(1)
    await box.getByRole('button', { name: 'Week before' }).click()
    await expect(box.getByText(/^Week before, /)).toBeVisible()
    // Picking another week starts again on that week, not on "Week before".
    await box.getByRole('link', { name: 'This week' }).click()
    await page.waitForURL((url) => !url.search.includes('week='))
    await expect(page.getByTestId('week-heat').getByRole('button', { name: 'This week' })).toHaveAttribute('aria-pressed', 'true')
  }
})

test('TC-INS-12: the Sales patterns download follows the week and compare on screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'downloads checked on desktop')
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights?tab=patterns')
  await page.getByTestId('week-heat').getByRole('link', { name: /Compare with the week before/ }).click()
  await page.waitForURL(/compare=1/)
  await page.getByRole('button', { name: 'Download' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Excel/ }).click()])
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await (await import('node:fs/promises')).readFile(await file.path()))
  expect(wb.worksheets.map((w) => w.name)).toEqual(expect.arrayContaining(['Sales by hour', 'Week before']))
})

test('TC-INS-13: changing the range keeps the chosen week and compare', async ({ page }) => {
  await loginWithForm(page, 'retail@demo.local')
  await page.goto('/insights?tab=patterns')
  await page.getByTestId('week-heat').getByRole('link', { name: 'Last week' }).click()
  await page.waitForURL(/week=/)
  await page.getByTestId('week-heat').getByRole('link', { name: /Compare with the week before/ }).click()
  await page.waitForURL(/compare=1/)
  await page.getByRole('navigation', { name: 'Time range' }).getByRole('link', { name: /6 months/ }).click()
  await page.waitForURL(/range=6m/)
  expect(page.url()).toMatch(/week=\d{4}-\d{2}-\d{2}/)
  expect(page.url()).toMatch(/compare=1/)
  await expect(page.getByTestId('week-heat').getByText(/^Last week, /)).toBeVisible()
})
