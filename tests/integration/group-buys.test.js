import { beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { insertFixture, resetTestDb } from './helpers.js'
import {
  addGroupBuyItem,
  cancelGroupBuyMember,
  checkoutSharedGroupBuy,
  createGroupBuy,
  getGroupBuyByToken,
  joinGroupBuy,
  listGroupBuys,
  lockGroupBuy,
  payGroupBuyHost,
  payGroupBuyMember,
} from '../../lib/data/groupBuys.js'
import { query } from '../../lib/db.js'

// Samuel's Group Buy store tests, now against MySQL, plus merchant isolation.

const M = randomUUID()
const OTHER = randomUUID()

const config = {
  title: 'Store test group',
  flow: 'split_link',
  minMembers: 2,
  maxMembers: 3,
  durationMinutes: 5,
  hostItemCents: 1000,
  hostVoucherCents: 200,
  reward: { type: 'flat_percent', value: 10 },
}

/** @param {any} r */
function ok(r) {
  if (!r.ok) throw new Error(r.error)
  return r
}

beforeAll(async () => {
  await resetTestDb()
  await insertFixture({ merchants: [{ id: M }, { id: OTHER }] })
})

describe('Group Buys in MySQL', () => {
  it('creates a group with the host as its first member', async () => {
    const created = ok(await createGroupBuy(M, config, { hostName: 'Tan' }))
    expect(created.group).toMatchObject({
      title: 'Store test group', status: 'open', activeMemberCount: 1, minMembers: 2, maxMembers: 3,
      pricing: { baseCents: 1000, discountCents: 0, dueCents: 1000 },
    })
    expect(created.group.members[0]).toMatchObject({ name: 'Tan', isHost: true, paymentStatus: 'pending' })
    expect(created.group.token).toMatch(/^[A-Za-z0-9_-]{32}$/)
  })

  it('refuses a bad config', async () => {
    expect(await createGroupBuy(M, { ...config, minMembers: 1 }, { hostName: 'Tan' })).toMatchObject({ ok: false })
  })

  it('removes a guest, clears earlier demo payments and uses base price below the minimum', async () => {
    const { group } = ok(await createGroupBuy(M, config, { hostName: 'Host' }))
    const joined = ok(await joinGroupBuy(group.token, 'Guest', { title: 'Sample lunch', amountCents: 2000 }))
    expect(joined.group.pricing.discountCents).toBe(300) // 10% of $10 + $20 once the minimum is reached
    ok(await lockGroupBuy(group.token, M))
    ok(await payGroupBuyMember(group.token, joined.memberAccessToken))

    const left = ok(await cancelGroupBuyMember(group.token, joined.memberAccessToken))
    expect(left.group).toMatchObject({
      status: 'locked',
      activeMemberCount: 1,
      voidedDemoPayments: 1,
      pricing: { baseCents: 1000, discountCents: 0, dueCents: 1000 },
    })
    expect(left.group.members.find((m) => m.isHost).paymentStatus).toBe('pending')

    const completed = ok(await payGroupBuyHost(group.token, M))
    expect(completed.group).toMatchObject({ status: 'complete', hostVoucherIssued: true, pricing: { discountCents: 0 } })
  })

  it('locks a qualifying group at expiry and fails one below minimum', async () => {
    const t0 = Date.parse('2026-11-23T12:00:00.000Z')
    const enough = ok(await createGroupBuy(M, config, { hostName: 'Host', now: t0 }))
    ok(await joinGroupBuy(enough.group.token, 'Guest', { title: 'Sample lunch', amountCents: 1000 }, { now: t0 + 1000 }))
    const tooSmall = ok(await createGroupBuy(M, config, { hostName: 'Host', now: t0 }))

    const later = t0 + 5 * 60_000 + 1
    expect((await getGroupBuyByToken(enough.group.token, { now: later }))?.status).toBe('locked')
    expect((await getGroupBuyByToken(tooSmall.group.token, { now: later }))?.status).toBe('failed')
    // Joining after the window is refused, and the expiry is saved.
    expect(await joinGroupBuy(tooSmall.group.token, 'Late', { title: 'Lunch', amountCents: 500 }, { now: later })).toMatchObject({ ok: false })
    const [row] = await query('SELECT status FROM group_buys WHERE invite_token = ?', [tooSmall.group.token])
    expect(row.status).toBe('failed')
  })

  it('locks itself when full, and lets members add items only while open', async () => {
    const { group } = ok(await createGroupBuy(M, { ...config, maxMembers: 2 }, { hostName: 'Host' }))
    const joined = ok(await joinGroupBuy(group.token, 'Guest', { title: 'Lunch', amountCents: 1000 }))
    expect(joined.group.status).toBe('locked')
    expect(await addGroupBuyItem(group.token, joined.memberAccessToken, { title: 'Drink', amountCents: 300 })).toMatchObject({ ok: false })
  })

  it('adds items for a member with their own token only', async () => {
    const { group } = ok(await createGroupBuy(M, config, { hostName: 'Host' }))
    const joined = ok(await joinGroupBuy(group.token, 'Guest', { title: 'Lunch', amountCents: 1000 }))
    const added = ok(await addGroupBuyItem(group.token, joined.memberAccessToken, { title: 'Drink', amountCents: 300 }))
    expect(added.group.members.find((m) => m.name === 'Guest').items).toHaveLength(2)
    expect(await addGroupBuyItem(group.token, 'x'.repeat(32), { title: 'Drink', amountCents: 300 })).toMatchObject({ ok: false })
  })

  it('runs one shared checkout for a locked shared-cart group', async () => {
    const { group } = ok(await createGroupBuy(M, { ...config, flow: 'shared_cart' }, { hostName: 'Host' }))
    ok(await joinGroupBuy(group.token, 'Guest', { title: 'Lunch', amountCents: 1000 }))
    expect(await checkoutSharedGroupBuy(group.token, M)).toMatchObject({ ok: false })
    ok(await lockGroupBuy(group.token, M))
    expect((await checkoutSharedGroupBuy(group.token, M)).group).toMatchObject({ status: 'complete', hostVoucherIssued: true })
  })

  it("keeps a merchant out of another merchant's groups", async () => {
    const { group } = ok(await createGroupBuy(M, config, { hostName: 'Host' }))
    ok(await joinGroupBuy(group.token, 'Guest', { title: 'Lunch', amountCents: 1000 }))
    expect(await lockGroupBuy(group.token, OTHER)).toMatchObject({ ok: false })
    expect(await payGroupBuyHost(group.token, OTHER)).toMatchObject({ ok: false })
    expect(await listGroupBuys(OTHER)).toEqual([])
    expect((await listGroupBuys(M)).length).toBeGreaterThan(0)
  })

  it('never returns token hashes', async () => {
    const { group } = ok(await createGroupBuy(M, config, { hostName: 'Host' }))
    const joined = ok(await joinGroupBuy(group.token, 'Guest', { title: 'Lunch', amountCents: 1000 }))
    const text = JSON.stringify(await getGroupBuyByToken(group.token))
    expect(text).not.toContain(joined.memberAccessToken)
    expect(text).not.toMatch(/tokenHash|[0-9a-f]{64}/)
  })

  it('answers "not available" for a bad or unknown token', async () => {
    expect(await getGroupBuyByToken('nope')).toBeNull()
    expect(await getGroupBuyByToken('A'.repeat(32))).toBeNull()
    expect(await joinGroupBuy('A'.repeat(32), 'Guest', { title: 'Lunch', amountCents: 1000 })).toMatchObject({ ok: false })
  })
})
