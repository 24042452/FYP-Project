import { test, expect } from '@playwright/test'
import { loginWithForm } from './helpers.js'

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
  await expect(grid.getByText(/^Mon .+: (\$[\d,]+ on average|no sales)$/)).toBeVisible()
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
