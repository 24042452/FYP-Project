// Feature: Group Buys | checks the settings of a new group deal
const MAX_AMOUNT_CENTS = 10_000_000

/** @typedef {{type: 'flat_percent', value: number} | {type: 'flat_fixed', valueCents: number} | {type: 'tiered_percent', tiers: {members: number, percent: number}[]}} GroupBuyReward */
/** @typedef {{title: string, flow: 'shared_cart' | 'split_link', minMembers: number, maxMembers: number, durationMinutes: number, hostItemCents: number, hostVoucherCents: number, reward: GroupBuyReward}} GroupBuyConfig */

/**
 * Validate and normalize merchant-created Group Buy settings.
 * @param {unknown} input
 */
export function validateGroupBuyConfig(input) {
  // Section: Check the deal settings | name, checkout style, group size, time limit, amounts
  if (!input || typeof input !== 'object') return { ok: false, error: 'Enter the group deal details.' }
  const value = /** @type {Record<string, unknown>} */ (input)
  const title = typeof value.title === 'string' ? value.title.trim() : ''
  if (title.length < 3 || title.length > 60) return { ok: false, error: 'Give the deal a name between 3 and 60 characters.' }
  const flow = value.flow
  if (flow !== 'shared_cart' && flow !== 'split_link') return { ok: false, error: 'Choose a group checkout style.' }
  const minMembers = value.minMembers
  if (typeof minMembers !== 'number' || !Number.isInteger(minMembers) || minMembers < 2 || minMembers > 20) {
    return { ok: false, error: 'Minimum group size must be between 2 and 20 people.' }
  }
  const maxMembers = value.maxMembers
  if (typeof maxMembers !== 'number' || !Number.isInteger(maxMembers) || maxMembers < minMembers || maxMembers > 20) {
    return { ok: false, error: 'Maximum group size must be at least the minimum and no more than 20.' }
  }
  const durationMinutes = value.durationMinutes
  if (typeof durationMinutes !== 'number' || !Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 1440) {
    return { ok: false, error: 'The invite window must be between 5 minutes and 24 hours.' }
  }
  const hostItemCents = value.hostItemCents
  if (typeof hostItemCents !== 'number' || !Number.isSafeInteger(hostItemCents) || hostItemCents < 1 || hostItemCents > MAX_AMOUNT_CENTS) {
    return { ok: false, error: 'Enter a valid sample item price for the host.' }
  }
  const hostVoucherCents = value.hostVoucherCents
  if (typeof hostVoucherCents !== 'number' || !Number.isSafeInteger(hostVoucherCents) || hostVoucherCents < 0 || hostVoucherCents > MAX_AMOUNT_CENTS) {
    return { ok: false, error: 'Enter a valid host voucher amount.' }
  }

  // Section: Check the reward | same %, same $ or tiered
  const reward = value.reward
  if (!reward || typeof reward !== 'object' || Array.isArray(reward)) return { ok: false, error: 'Choose a group reward.' }
  const rewardValue = /** @type {Record<string, unknown>} */ (reward)
  const base = { title, flow, minMembers, maxMembers, durationMinutes, hostItemCents, hostVoucherCents }
  if (rewardValue.type === 'flat_percent') {
    const percent = rewardValue.value
    if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < 1 || percent > 100) {
      return { ok: false, error: 'Enter a flat discount from 1% to 100%.' }
    }
    return { ok: true, value: { ...base, reward: { type: 'flat_percent', value: percent } } }
  }
  if (rewardValue.type === 'flat_fixed') {
    const valueCents = rewardValue.valueCents
    if (typeof valueCents !== 'number' || !Number.isSafeInteger(valueCents) || valueCents < 1 || valueCents > MAX_AMOUNT_CENTS) {
      return { ok: false, error: 'Enter a fixed discount greater than $0.' }
    }
    return { ok: true, value: { ...base, reward: { type: 'flat_fixed', valueCents } } }
  }
  const tiersInput = rewardValue.tiers
  if (rewardValue.type !== 'tiered_percent' || !Array.isArray(tiersInput) || tiersInput.length < 1 || tiersInput.length > 19) {
    return { ok: false, error: 'Choose a valid reward structure.' }
  }
  const tiers = /** @type {{members: number, percent: number}[]} */ ([])
  let previousMembers = minMembers - 1
  let previousPercent = 0
  for (const rawTier of tiersInput) {
    if (!rawTier || typeof rawTier !== 'object' || Array.isArray(rawTier)) {
      return { ok: false, error: 'Reward tiers must increase by group size and discount.' }
    }
    const tier = /** @type {Record<string, unknown>} */ (rawTier)
    const members = tier.members
    const percent = tier.percent
    if (typeof members !== 'number' || !Number.isInteger(members) || members <= previousMembers || members > maxMembers ||
      typeof percent !== 'number' || !Number.isInteger(percent) || percent <= previousPercent || percent > 100) {
      return { ok: false, error: 'Reward tiers must increase by group size and discount.' }
    }
    tiers.push({ members, percent })
    previousMembers = members
    previousPercent = percent
  }
  if (tiers[0].members !== minMembers) return { ok: false, error: 'The first reward tier must start at the minimum group size.' }
  return { ok: true, value: { ...base, reward: { type: 'tiered_percent', tiers } } }
}

// Section: Discount maths | per member at the current group size
/**
 * Discount for one member's order at the active group size.
 * @param {{minMembers: number, reward: GroupBuyReward}} config
 * @param {number} memberCount
 * @param {number} orderCents
 */
export function discountForOrder(config, memberCount, orderCents) {
  if (!Number.isSafeInteger(orderCents) || orderCents <= 0 || memberCount < config.minMembers) return 0
  const reward = config.reward
  if (reward.type === 'flat_percent') return Math.min(orderCents, Math.round(orderCents * reward.value / 100))
  if (reward.type === 'flat_fixed') return Math.min(orderCents, reward.valueCents)
  const tier = [...(reward.tiers ?? [])].reverse().find((item) => memberCount >= item.members)
  return tier ? Math.min(orderCents, Math.round(orderCents * tier.percent / 100)) : 0
}

// Section: Group pricing | what each member pays
/**
 * Calculate final demo pricing for active members. An undersized group pays base price.
 * @param {{config: Parameters<typeof discountForOrder>[0], members: {active: boolean, items: {amountCents: number}[]}[]}} group
 */
export function calculateGroupPricing(group) {
  const members = group.members.filter((member) => member.active)
  const memberCount = members.length
  const lines = members.map((member) => {
    const baseCents = member.items.reduce((sum, item) => sum + item.amountCents, 0)
    const discountCents = discountForOrder(group.config, memberCount, baseCents)
    return { baseCents, discountCents, dueCents: baseCents - discountCents }
  })
  return {
    memberCount,
    baseCents: lines.reduce((sum, line) => sum + line.baseCents, 0),
    discountCents: lines.reduce((sum, line) => sum + line.discountCents, 0),
    dueCents: lines.reduce((sum, line) => sum + line.dueCents, 0),
    lines,
  }
}
