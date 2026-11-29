import { test, expect } from '@playwright/test'
import { loginWithForm, resetMarketingAdditions } from './helpers.js'

// Samuel's marketing additions: the voucher split preview (Offers > Voucher partners), promotions the merchant
// builds themself (Promotions > Your own) and Group Buys with public invite links. From his e2e tests, now
// against the MySQL-backed pages.

test.beforeEach(async () => {
  await resetMarketingAdditions('hawker@demo.local')
})

/** A new browser for a customer (no portal login), on the same server. */
async function guestPage(page) {
  const ctx = await page.context().browser().newContext({ baseURL: test.info().project.use.baseURL })
  return { ctx, guest: await ctx.newPage() }
}

test('TC-VOU-01: voucher split preview keeps issuer and NETS amounts separate', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/offers')
  await page.getByRole('link', { name: 'Voucher partners' }).click()
  await expect(page).toHaveURL(/view=vouchers/)

  await expect(page.getByText('2 issuer connections for this demo')).toBeVisible()
  await page.getByRole('button', { name: 'Use Kopi Corner eVoucher in split example' }).click()
  await expect(page.getByLabel('Kopi Corner eVoucher sample balance')).toHaveValue('25.00')
  await page.getByRole('button', { name: 'Simulate the split' }).click()

  const result = page.getByTestId('split-payment-result')
  await expect(result).toContainText('Issuer voucher')
  await expect(result).toContainText('$25.00')
  await expect(result).toContainText('NETS QR')
  await expect(result).toContainText('$55.00')
  await expect(result).toContainText('One sale: $80.00')
})

test('TC-OWN-01: create, preview, simulate and keep a promotion (saved in the database)', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/campaigns')
  await page.getByRole('link', { name: 'Your own' }).click()
  await expect(page).toHaveURL(/view=own/)
  await expect(page.getByTestId('promotion-stats')).toContainText('147')

  const form = page.getByTestId('create-promotion-form')
  await form.getByLabel('Promotion name').fill('E2E weekday offer')
  await form.getByLabel('Share code').fill('E2EWEEK')
  await form.getByRole('button', { name: 'Start promotion' }).click()
  await expect(form.getByText('Started. Customers can use E2EWEEK.')).toBeVisible()
  const card = page.getByTestId('custom-promotion').filter({ hasText: 'E2E weekday offer' })
  await expect(card).toBeVisible()
  await expect(card.getByText('E2EWEEK', { exact: true })).toBeVisible()

  await card.getByRole('button', { name: 'Try this offer' }).click()
  await expect(page.getByTestId('promotion-preview')).toContainText('Eligible: $4.00 off')
  await page.getByRole('button', { name: 'Simulate redemption' }).click()
  await expect(page.getByText(/Demo redemption recorded/)).toBeVisible()
  await expect(page.getByTestId('promotion-stats')).toContainText('148')

  // A second promotion with the same code is refused on the server.
  await form.getByLabel('Promotion name').fill('Another offer')
  await form.getByLabel('Share code').fill('E2EWEEK')
  await form.getByRole('button', { name: 'Start promotion' }).click()
  await expect(form.getByText('That promotion code is already in use.')).toBeVisible()

  await page.reload()
  await expect(page.getByTestId('custom-promotion').filter({ hasText: 'E2E weekday offer' })).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('TC-OWN-02: pause a promotion', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/campaigns?view=own')
  const card = page.getByTestId('custom-promotion').filter({ hasText: 'Spend $30, save $5' })
  await card.getByRole('button', { name: 'Pause Spend $30, save $5' }).click()
  await expect(card.getByText('Paused', { exact: true })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Activate Spend $30, save $5' })).toBeVisible()
})

test('TC-GB-01: split-link group locks at capacity and finishes after every demo payment', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/group-buys')
  await expect(page.getByRole('heading', { name: 'Group Buys', exact: true })).toBeVisible()

  const title = `E2E split group ${Date.now()}`
  await page.getByLabel('Deal name').fill(title)
  await page.getByLabel('Maximum people').fill('2')
  await page.getByRole('button', { name: 'Create group deal' }).click()
  const card = page.getByTestId('group-buy-card').filter({ hasText: title })
  await expect(card).toBeVisible()

  const invitePath = await card.getByRole('textbox', { name: 'Invite link' }).inputValue()
  const { ctx, guest } = await guestPage(page)
  await guest.goto(invitePath)
  await expect(guest.getByRole('heading', { name: title })).toBeVisible()
  await guest.getByLabel('Your display name').fill('Guest One')
  await guest.getByLabel('Sample order').fill('Coffee and toast')
  await guest.getByLabel('Sample price ($)').fill('12.00')
  await guest.getByRole('button', { name: 'Join group' }).click()
  await guest.getByRole('button', { name: 'Simulate my payment' }).click()
  await expect(guest.getByText('Your sample payment is marked complete. No money was charged.')).toBeVisible()

  await card.getByRole('button', { name: 'Mark host demo payment' }).click()
  await expect(card.getByText('Demo complete')).toBeVisible()
  await expect(guest.getByText('Group deal complete')).toBeVisible()
  await expect(card).toContainText('merchant-funded demo voucher')
  await ctx.close()
})

test('TC-GB-02: shared-cart guests add items before the host runs one checkout', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/group-buys')
  const title = `E2E shared group ${Date.now()}`
  await page.getByLabel('Deal name').fill(title)
  await page.getByLabel('How customers check out').selectOption('shared_cart')
  await page.getByLabel('Maximum people').fill('3')
  await page.getByRole('button', { name: 'Create group deal' }).click()
  const card = page.getByTestId('group-buy-card').filter({ hasText: title })
  await expect(card).toBeVisible()

  const { ctx, guest } = await guestPage(page)
  await guest.goto(await card.getByRole('textbox', { name: 'Invite link' }).inputValue())
  await guest.getByLabel('Your display name').fill('Guest Two')
  await guest.getByLabel('Sample order').fill('Tea')
  await guest.getByLabel('Sample price ($)').fill('4.00')
  await guest.getByRole('button', { name: 'Join group' }).click()
  await guest.getByLabel('Add another sample item').fill('Snack')
  await guest.getByLabel('Price ($)').fill('3.00')
  await guest.getByRole('button', { name: 'Add item' }).click()
  await expect(guest.getByText('Sample item added to your order.')).toBeVisible()

  await expect(card.getByRole('button', { name: 'Lock group' })).toBeEnabled()
  await card.getByRole('button', { name: 'Lock group' }).click()
  await card.getByRole('button', { name: 'Simulate one shared checkout' }).click()
  await expect(card.getByText('Demo complete')).toBeVisible()
  await expect(guest.getByText('Group deal complete')).toBeVisible()
  await ctx.close()
})

test('TC-GB-03: a member who leaves is removed and the rest pay the recalculated base price', async ({ page }) => {
  await loginWithForm(page, 'hawker@demo.local')
  await page.goto('/group-buys')
  const title = `E2E cancellation group ${Date.now()}`
  await page.getByLabel('Deal name').fill(title)
  await page.getByLabel('Minimum people').fill('3')
  await page.getByLabel('Maximum people').fill('4')
  await page.getByRole('button', { name: 'Create group deal' }).click()
  const card = page.getByTestId('group-buy-card').filter({ hasText: title })
  await expect(card).toBeVisible()
  const invitePath = await card.getByRole('textbox', { name: 'Invite link' }).inputValue()
  const one = await guestPage(page)
  const two = await guestPage(page)

  await one.guest.goto(invitePath)
  await one.guest.getByLabel('Your display name').fill('Guest Three')
  await one.guest.getByLabel('Sample order').fill('Lunch')
  await one.guest.getByLabel('Sample price ($)').fill('15.00')
  await one.guest.getByRole('button', { name: 'Join group' }).click()
  await expect(one.guest.getByText('You joined the demo group.', { exact: false })).toBeVisible()
  await two.guest.goto(invitePath)
  await two.guest.getByLabel('Your display name').fill('Guest Four')
  await two.guest.getByLabel('Sample order').fill('Drink')
  await two.guest.getByLabel('Sample price ($)').fill('5.00')
  await two.guest.getByRole('button', { name: 'Join group' }).click()
  await expect(two.guest.getByText('You joined the demo group.', { exact: false })).toBeVisible()

  await expect(card.getByRole('button', { name: 'Lock group' })).toBeEnabled()
  await card.getByRole('button', { name: 'Lock group' }).click()
  await one.guest.getByRole('button', { name: 'Simulate my payment' }).click()
  await two.guest.getByRole('button', { name: 'Leave group' }).click()
  await expect(two.guest.getByText('You left the group. The remaining members’ sample prices were recalculated.')).toBeVisible()
  await expect(one.guest.getByText('The group is below its minimum. The discount has been removed and active members pay the base sample price.')).toBeVisible()

  await card.getByRole('button', { name: 'Mark host demo payment' }).click()
  await one.guest.getByRole('button', { name: 'Simulate my payment' }).click()
  await expect(card.getByText('Demo complete')).toBeVisible()
  await one.ctx.close()
  await two.ctx.close()
})

test('TC-GB-04: an outlet manager is sent Home from Group Buys; the invite API needs no login', async ({ page, request }) => {
  await loginWithForm(page, 'kopi.bedok@demo.local')
  await page.goto('/group-buys')
  await expect(page).toHaveURL((url) => url.pathname === '/')
  const res = await request.get('/api/group-buys/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
  expect(res.status()).toBe(404)
  const mine = await request.get('/api/group-buys')
  expect(mine.status()).toBe(401)
})
