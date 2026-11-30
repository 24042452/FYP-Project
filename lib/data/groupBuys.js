// Feature: Group Buys | database: group deals, members and items
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { query, withTransaction } from '../db.js'
import { calculateGroupPricing, validateGroupBuyConfig } from '../group-buys/rules.js'

// Group Buys: a merchant-funded group deal customers join from an invite link (/group-buy/<token>).
// Merchant functions take the session merchant id and only touch that merchant's groups. Guest functions take
// the invite token (and, to act as a member, the member's own access token, stored only as a SHA-256 hash).
// Nothing here takes a payment: payments are marked as simulated.

// Section: Limits and tokens | items per person, invite and member tokens
const MAX_ITEMS_PER_MEMBER = 5
const ITEM_MAX_CENTS = 10_000_000

/** @param {string} t */
const hash = (t) => createHash('sha256').update(t).digest('hex')
const newToken = () => randomBytes(24).toString('base64url')
/** @param {number} ms */
const dt = (ms) => new Date(ms).toISOString().replace('T', ' ').replace('Z', '')
const TOKEN_RE = /^[A-Za-z0-9_-]{20,43}$/

/**
 * @typedef {{id: string, name: string, isHost: boolean, active: boolean, tokenHash: string | null,
 *   paymentStatus: 'not_required'|'pending'|'paid'|'void', items: {title: string, amountCents: number}[]}} Member
 * @typedef {{id: string, token: string, merchantId: string, status: 'open'|'locked'|'complete'|'failed',
 *   createdAt: string, expiresAt: number, lockedAt: number | null, hostVoucherIssued: boolean,
 *   voidedDemoPayments: number, note: string, members: Member[],
 *   config: {title: string, flow: 'shared_cart'|'split_link', minMembers: number, maxMembers: number,
 *     durationMinutes: number, hostVoucherCents: number, reward: any}}} Group
 * @typedef {(sql: string, params?: any[]) => Promise<any>} Exec
 */

/** @param {any} v */
const ms = (v) => (v == null ? null : new Date(v instanceof Date ? v : `${String(v).replace(' ', 'T')}Z`).getTime())

// Section: Read group deals | with their members and items
/**
 * Load groups (with members and items) matching `where`.
 * @param {Exec} exec
 * @param {string} where SQL on group_buys g
 * @param {any[]} params
 * @param {boolean} [lock] FOR UPDATE on the group rows (inside a transaction)
 * @returns {Promise<Group[]>}
 */
async function loadGroups(exec, where, params, lock = false) {
  const rows = await exec(
    `SELECT g.group_buy_id AS id, g.invite_token AS token, g.merchant_id AS merchantId, g.title, g.flow,
            g.min_members AS minMembers, g.max_members AS maxMembers, g.duration_minutes AS durationMinutes, g.reward,
            g.host_voucher_cents AS hostVoucherCents, g.status, g.expires_at AS expiresAt, g.locked_at AS lockedAt,
            g.host_voucher_issued AS hostVoucherIssued, g.voided_demo_payments AS voidedDemoPayments, g.note, g.created_at AS createdAt
       FROM group_buys g WHERE ${where} ORDER BY g.created_at DESC, g.group_buy_id${lock ? ' FOR UPDATE' : ''}`,
    params,
  )
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const marks = ids.map(() => '?').join(', ')
  const members = await exec(
    `SELECT group_buy_member_id AS id, group_buy_id AS groupId, name, is_host AS isHost, active, access_token_hash AS tokenHash, payment_status AS paymentStatus
       FROM group_buy_members WHERE group_buy_id IN (${marks}) ORDER BY joined_at, is_host DESC, group_buy_member_id`,
    ids,
  )
  const items = await exec(
    `SELECT group_buy_member_id AS memberId, title, amount_cents AS amountCents
       FROM group_buy_items WHERE group_buy_id IN (${marks}) ORDER BY created_at, group_buy_item_id`,
    ids,
  )
  return rows.map((r) => ({
    id: r.id,
    token: r.token,
    merchantId: r.merchantId,
    status: r.status,
    createdAt: new Date(/** @type {number} */ (ms(r.createdAt))).toISOString(),
    expiresAt: /** @type {number} */ (ms(r.expiresAt)),
    lockedAt: ms(r.lockedAt),
    hostVoucherIssued: Boolean(r.hostVoucherIssued),
    voidedDemoPayments: Number(r.voidedDemoPayments),
    note: r.note,
    config: {
      title: r.title,
      flow: r.flow,
      minMembers: Number(r.minMembers),
      maxMembers: Number(r.maxMembers),
      durationMinutes: Number(r.durationMinutes),
      hostVoucherCents: Number(r.hostVoucherCents),
      reward: typeof r.reward === 'string' ? JSON.parse(r.reward) : r.reward,
    },
    members: members
      .filter((m) => m.groupId === r.id)
      .map((m) => ({
        id: m.id,
        name: m.name,
        isHost: Boolean(m.isHost),
        active: Boolean(m.active),
        tokenHash: m.tokenHash,
        paymentStatus: m.paymentStatus,
        items: items.filter((i) => i.memberId === m.id).map((i) => ({ title: i.title, amountCents: Number(i.amountCents) })),
      })),
  }))
}

/** @param {Group} g */
const activeMembers = (g) => g.members.filter((m) => m.active)

// Section: Invite time limit | lock or fail the group when time is up
/**
 * An open group whose invite window has passed locks (minimum reached) or fails. Changes `g` in place;
 * returns true when the status changed.
 * @param {Group} g
 * @param {number} now
 */
function expire(g, now) {
  if (g.status !== 'open' || now < g.expiresAt) return false
  if (activeMembers(g).length >= g.config.minMembers) {
    g.status = 'locked'
    g.lockedAt = now
  } else g.status = 'failed'
  return true
}

// Section: Save group changes
/** Save a group's own fields after a change. @param {Exec} exec @param {Group} g */
async function saveGroup(exec, g) {
  await exec(
    `UPDATE group_buys SET status = ?, locked_at = ?, host_voucher_issued = ?, voided_demo_payments = ?, note = ?
      WHERE group_buy_id = ? AND merchant_id = ?`,
    [g.status, g.lockedAt == null ? null : dt(g.lockedAt), g.hostVoucherIssued ? 1 : 0, g.voidedDemoPayments, g.note, g.id, g.merchantId],
  )
}

// Section: What the pages see | never the merchant id or token hashes
/**
 * What the pages and the API see: never the merchant id or any token hash.
 * @param {Group} g
 */
export function snapshot(g) {
  const pricing = calculateGroupPricing(g)
  const active = activeMembers(g)
  return {
    id: g.id,
    token: g.token,
    title: g.config.title,
    flow: g.config.flow,
    status: g.status,
    createdAt: g.createdAt,
    expiresAt: g.expiresAt,
    lockedAt: g.lockedAt,
    minMembers: g.config.minMembers,
    maxMembers: g.config.maxMembers,
    durationMinutes: g.config.durationMinutes,
    reward: g.config.reward,
    hostVoucherCents: g.config.hostVoucherCents,
    hostVoucherIssued: g.hostVoucherIssued,
    voidedDemoPayments: g.voidedDemoPayments,
    note: g.note,
    activeMemberCount: pricing.memberCount,
    pricing: {
      baseCents: pricing.baseCents,
      discountCents: pricing.discountCents,
      dueCents: pricing.dueCents,
      members: active.map((m, i) => ({
        id: m.id,
        name: m.name,
        isHost: m.isHost,
        paymentStatus: m.paymentStatus,
        items: m.items.map(({ title, amountCents }) => ({ title, amountCents })),
        ...pricing.lines[i],
      })),
    },
    members: g.members.map((m) => ({
      id: m.id,
      name: m.name,
      isHost: m.isHost,
      active: m.active,
      paymentStatus: m.paymentStatus,
      items: m.items.map(({ title, amountCents }) => ({ title, amountCents })),
    })),
  }
}

// Section: Lock one group while changing it
/**
 * Run `fn` on one group, locked, after applying any expiry. Returns {ok:false} when not found.
 * @template T
 * @param {{token: string, merchantId?: string, now?: number}} p
 * @param {(g: Group, exec: Exec) => Promise<T>} fn
 * @returns {Promise<T | {ok: false, error: string}>}
 */
function withGroup({ token, merchantId, now = Date.now() }, fn) {
  const notFound = merchantId ? 'This group was not found for your merchant.' : 'This group link is not available.'
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return Promise.resolve({ ok: false, error: notFound })
  return withTransaction(async (exec) => {
    const where = merchantId ? 'g.invite_token = ? AND g.merchant_id = ?' : 'g.invite_token = ?'
    const [g] = await loadGroups(exec, where, merchantId ? [token, merchantId] : [token], true)
    if (!g) return { ok: false, error: notFound }
    if (expire(g, now)) await saveGroup(exec, g)
    return fn(g, exec)
  })
}

// Section: Guest checks | member from their access token, sample item check
/**
 * The guest's member record, from their access token.
 * @param {Group} g
 * @param {unknown} accessToken
 */
function memberFor(g, accessToken) {
  if (typeof accessToken !== 'string' || accessToken.length < 24) return null
  const h = hash(accessToken)
  return g.members.find((m) => m.active && m.tokenHash === h) ?? null
}

/** Check a sample item from a guest. @param {any} item */
function cleanItem(item) {
  const title = typeof item?.title === 'string' ? item.title.trim() : ''
  if (title.length < 2 || title.length > 60) return null
  if (!Number.isSafeInteger(item?.amountCents) || item.amountCents < 1 || item.amountCents > ITEM_MAX_CENTS) return null
  return { title, amountCents: item.amountCents }
}

/** @param {Exec} exec @param {Group} g @param {string} memberId @param {{title: string, amountCents: number}} item @param {number} now */
async function insertItem(exec, g, memberId, item, now) {
  await exec(
    `INSERT INTO group_buy_items (group_buy_item_id, group_buy_member_id, group_buy_id, merchant_id, title, amount_cents, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), memberId, g.id, g.merchantId, item.title, item.amountCents, dt(now)],
  )
}

// Section: Create a group deal | the host is the first member
/**
 * Create a group deal for the signed-in merchant; the host is its first member.
 * @param {string} merchantId
 * @param {unknown} input
 * @param {{hostName: string, userId?: string | null, now?: number}} who
 */
export async function createGroupBuy(merchantId, input, { hostName, userId = null, now = Date.now() }) {
  const checked = validateGroupBuyConfig(input)
  if (!checked.ok) return checked
  const c = checked.value
  const id = randomUUID()
  const token = newToken()
  const hostId = randomUUID()
  await withTransaction(async (exec) => {
    await exec(
      `INSERT INTO group_buys (group_buy_id, merchant_id, invite_token, title, flow, min_members, max_members, duration_minutes,
         reward, host_voucher_cents, status, expires_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
      [id, merchantId, token, c.title, c.flow, c.minMembers, c.maxMembers, c.durationMinutes, JSON.stringify(c.reward),
        c.hostVoucherCents, dt(now + c.durationMinutes * 60_000), userId, dt(now)],
    )
    await exec(
      `INSERT INTO group_buy_members (group_buy_member_id, group_buy_id, merchant_id, name, is_host, active, access_token_hash, payment_status, joined_at)
       VALUES (?, ?, ?, ?, 1, 1, NULL, ?, ?)`,
      [hostId, id, merchantId, String(hostName || 'Host').trim().slice(0, 40) || 'Host', c.flow === 'split_link' ? 'pending' : 'not_required', dt(now)],
    )
    await exec(
      `INSERT INTO group_buy_items (group_buy_item_id, group_buy_member_id, group_buy_id, merchant_id, title, amount_cents, created_at)
       VALUES (?, ?, ?, ?, 'Host sample item', ?, ?)`,
      [randomUUID(), hostId, id, merchantId, c.hostItemCents, dt(now)],
    )
  })
  const group = await getGroupBuyForMerchant(merchantId, token, { now })
  return { ok: true, group }
}

// Section: Your group deals and the invite page | read only
/**
 * This merchant's group deals, newest first (expiry shown as it stands now).
 * @param {string} merchantId
 * @param {{now?: number}} [opts]
 */
export async function listGroupBuys(merchantId, { now = Date.now() } = {}) {
  const groups = await loadGroups(query, 'g.merchant_id = ?', [merchantId])
  return groups.map((g) => {
    expire(g, now)
    return snapshot(g)
  })
}

/** @param {string} merchantId @param {string} token @param {{now?: number}} [opts] */
async function getGroupBuyForMerchant(merchantId, token, { now = Date.now() } = {}) {
  const [g] = await loadGroups(query, 'g.invite_token = ? AND g.merchant_id = ?', [token, merchantId])
  if (!g) return null
  expire(g, now)
  return snapshot(g)
}

/**
 * The group behind an invite link, for anyone with the link.
 * @param {string} token
 * @param {{now?: number}} [opts]
 */
export async function getGroupBuyByToken(token, { now = Date.now() } = {}) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null
  const [g] = await loadGroups(query, 'g.invite_token = ?', [token])
  if (!g) return null
  expire(g, now)
  return snapshot(g)
}

// Section: Join this group
/**
 * A guest joins with a display name and one sample item.
 * @param {string} token
 * @param {unknown} displayName
 * @param {unknown} item
 * @param {{now?: number}} [opts]
 */
export function joinGroupBuy(token, displayName, item, { now = Date.now() } = {}) {
  return withGroup({ token, now }, async (g, exec) => {
    if (g.status !== 'open') return { ok: false, error: 'This group is no longer accepting people.' }
    const name = typeof displayName === 'string' ? displayName.trim() : ''
    if (name.length < 2 || name.length > 40) return { ok: false, error: 'Enter a name between 2 and 40 characters.' }
    const clean = cleanItem(item)
    if (!clean) return { ok: false, error: 'Add a sample item name and a valid price to join.' }
    if (activeMembers(g).length >= g.config.maxMembers) return { ok: false, error: 'This group is full.' }
    const memberId = randomUUID()
    const accessToken = newToken()
    const paymentStatus = g.config.flow === 'split_link' ? 'pending' : 'not_required'
    await exec(
      `INSERT INTO group_buy_members (group_buy_member_id, group_buy_id, merchant_id, name, is_host, active, access_token_hash, payment_status, joined_at)
       VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?)`,
      [memberId, g.id, g.merchantId, name, hash(accessToken), paymentStatus, dt(now)],
    )
    await insertItem(exec, g, memberId, clean, now)
    g.members.push({ id: memberId, name, isHost: false, active: true, tokenHash: hash(accessToken), paymentStatus, items: [clean] })
    if (activeMembers(g).length >= g.config.maxMembers) {
      g.status = 'locked'
      g.lockedAt = now
      await saveGroup(exec, g)
    }
    return { ok: true, group: snapshot(g), memberId, memberAccessToken: accessToken }
  })
}

// Section: Add a sample item
/**
 * A guest adds another sample item while the group is open.
 * @param {string} token
 * @param {unknown} accessToken
 * @param {unknown} item
 * @param {{now?: number}} [opts]
 */
export function addGroupBuyItem(token, accessToken, item, { now = Date.now() } = {}) {
  return withGroup({ token, now }, async (g, exec) => {
    const member = memberFor(g, accessToken)
    if (!member) return { ok: false, error: 'Your group session is no longer available. Join again to continue.' }
    if (g.status !== 'open') return { ok: false, error: 'The host has locked this group; orders can no longer change.' }
    const clean = cleanItem(item)
    if (!clean) return { ok: false, error: 'Enter an item name and a valid price.' }
    if (member.items.length >= MAX_ITEMS_PER_MEMBER) return { ok: false, error: 'Each person can add up to 5 demo items.' }
    await insertItem(exec, g, member.id, clean, now)
    member.items.push(clean)
    return { ok: true, group: snapshot(g) }
  })
}

// Section: Lock group
/**
 * The merchant locks an open group once the minimum is reached.
 * @param {string} token
 * @param {string} merchantId
 * @param {{now?: number}} [opts]
 */
export function lockGroupBuy(token, merchantId, { now = Date.now() } = {}) {
  return withGroup({ token, merchantId, now }, async (g, exec) => {
    if (g.status !== 'open') return { ok: false, error: 'This group is no longer open.' }
    if (activeMembers(g).length < g.config.minMembers) return { ok: false, error: 'Wait until the minimum group size is reached before locking.' }
    g.status = 'locked'
    g.lockedAt = now
    await saveGroup(exec, g)
    return { ok: true, group: snapshot(g) }
  })
}

// Section: Simulated payments | Simulate my payment, Mark host demo payment
/** Mark one member paid (split link); completes the group when everyone has. @param {Exec} exec @param {Group} g @param {Member} member */
async function markPaid(exec, g, member) {
  if (g.status !== 'locked') return { ok: false, error: 'This group is not waiting for demo payments.' }
  if (g.config.flow !== 'split_link') return { ok: false, error: 'This group uses one shared checkout.' }
  if (member.paymentStatus === 'paid') return { ok: true, group: snapshot(g) }
  member.paymentStatus = 'paid'
  await exec("UPDATE group_buy_members SET payment_status = 'paid' WHERE group_buy_member_id = ? AND group_buy_id = ?", [member.id, g.id])
  if (activeMembers(g).every((m) => m.paymentStatus === 'paid')) {
    g.status = 'complete'
    g.hostVoucherIssued = g.config.hostVoucherCents > 0
    await saveGroup(exec, g)
  }
  return { ok: true, group: snapshot(g) }
}

/**
 * A guest marks their own (simulated) payment.
 * @param {string} token
 * @param {unknown} accessToken
 * @param {{now?: number}} [opts]
 */
export function payGroupBuyMember(token, accessToken, { now = Date.now() } = {}) {
  return withGroup({ token, now }, async (g, exec) => {
    const member = memberFor(g, accessToken)
    if (!member) return { ok: false, error: 'Your group session is no longer available. Join again to continue.' }
    return markPaid(exec, g, member)
  })
}

/**
 * The merchant marks the host's (simulated) payment.
 * @param {string} token
 * @param {string} merchantId
 * @param {{now?: number}} [opts]
 */
export function payGroupBuyHost(token, merchantId, { now = Date.now() } = {}) {
  return withGroup({ token, merchantId, now }, async (g, exec) => {
    const host = g.members.find((m) => m.isHost)
    if (!host) return { ok: false, error: 'The host participant could not be found.' }
    return markPaid(exec, g, host)
  })
}

// Section: Simulate one shared checkout
/**
 * The merchant runs the one shared checkout of a locked shared-cart group (simulated).
 * @param {string} token
 * @param {string} merchantId
 * @param {{now?: number}} [opts]
 */
export function checkoutSharedGroupBuy(token, merchantId, { now = Date.now() } = {}) {
  return withGroup({ token, merchantId, now }, async (g, exec) => {
    if (g.config.flow !== 'shared_cart' || g.status !== 'locked') {
      return { ok: false, error: 'Lock a shared-cart group before running its demo checkout.' }
    }
    g.status = 'complete'
    g.hostVoucherIssued = g.config.hostVoucherCents > 0
    await saveGroup(exec, g)
    return { ok: true, group: snapshot(g) }
  })
}

// Section: Leave group | prices worked out again
/**
 * A guest leaves a locked split-link group: prices are worked out again and earlier payment marks are cleared.
 * @param {string} token
 * @param {unknown} accessToken
 * @param {{now?: number}} [opts]
 */
export function cancelGroupBuyMember(token, accessToken, { now = Date.now() } = {}) {
  return withGroup({ token, now }, async (g, exec) => {
    const member = memberFor(g, accessToken)
    if (!member || member.isHost) return { ok: false, error: 'Only a guest participant can leave this group.' }
    if (g.status !== 'locked' || g.config.flow !== 'split_link') {
      return { ok: false, error: 'A member can leave after a split-link group is locked.' }
    }
    const previouslyPaid = activeMembers(g).filter((m) => m.paymentStatus === 'paid').length
    member.active = false
    member.paymentStatus = 'void'
    await exec(
      "UPDATE group_buy_members SET active = 0, payment_status = 'void' WHERE group_buy_member_id = ? AND group_buy_id = ?",
      [member.id, g.id],
    )
    for (const m of activeMembers(g)) m.paymentStatus = 'pending'
    await exec("UPDATE group_buy_members SET payment_status = 'pending' WHERE group_buy_id = ? AND active = 1", [g.id])
    g.voidedDemoPayments += previouslyPaid
    g.note = 'A member left. Final prices were recalculated; earlier demo payment marks were cleared.'
    await saveGroup(exec, g)
    return { ok: true, group: snapshot(g) }
  })
}
