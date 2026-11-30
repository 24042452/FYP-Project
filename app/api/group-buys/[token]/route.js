// Feature: Group Buys | API for one group deal by invite link: view, join, close
import { getGroupBuyMerchant, groupBuyJson } from '@/lib/group-buys/http'
import {
  addGroupBuyItem,
  cancelGroupBuyMember,
  checkoutSharedGroupBuy,
  getGroupBuyByToken,
  joinGroupBuy,
  lockGroupBuy,
  payGroupBuyHost,
  payGroupBuyMember,
} from '@/lib/data/groupBuys'

export const runtime = 'nodejs'

// One group deal by its invite token. Public (no portal login): guests join, add items, pay (simulated) and
// leave with their own access token. Lock, shared checkout and host payment need the merchant's session.

// Section: GET | show one group deal by its invite link
export async function GET(_request, { params }) {
  const { token } = await params
  const group = await getGroupBuyByToken(token)
  if (!group) return groupBuyJson({ error: 'This group link is not available.' }, 404)
  return groupBuyJson({ group })
}

// Section: POST | a group action: join, add item, pay, cancel, lock, checkout or host pay
export async function POST(request, { params }) {
  const { token } = await params
  let body
  try {
    body = await request.json()
  } catch {
    return groupBuyJson({ error: 'Send the group action as JSON.' }, 400)
  }
  if (!body || typeof body !== 'object' || typeof body.action !== 'string') {
    return groupBuyJson({ error: 'Choose a valid group action.' }, 400)
  }

  // Section: Guest actions | join, add an item, pay (simulated) or leave; no portal login needed
  if (body.action === 'join') {
    const result = await joinGroupBuy(token, body.name, body.item)
    return result.ok ? groupBuyJson(result, 201) : groupBuyJson({ error: result.error }, 400)
  }
  if (body.action === 'add-item') {
    const result = await addGroupBuyItem(token, body.memberAccessToken, body.item)
    return result.ok ? groupBuyJson(result) : groupBuyJson({ error: result.error }, 400)
  }
  if (body.action === 'pay') {
    const result = await payGroupBuyMember(token, body.memberAccessToken)
    return result.ok ? groupBuyJson(result) : groupBuyJson({ error: result.error }, 400)
  }
  if (body.action === 'cancel') {
    const result = await cancelGroupBuyMember(token, body.memberAccessToken)
    return result.ok ? groupBuyJson(result) : groupBuyJson({ error: result.error }, 400)
  }

  // Section: Merchant actions | lock, shared checkout and host payment need the merchant's login
  if (!['lock', 'checkout', 'host-pay'].includes(body.action)) {
    return groupBuyJson({ error: 'Choose a valid group action.' }, 400)
  }
  const access = await getGroupBuyMerchant({ write: true })
  if (access.error) return access.error
  const merchantId = access.merchant.id
  const result =
    body.action === 'lock'
      ? await lockGroupBuy(token, merchantId)
      : body.action === 'checkout'
        ? await checkoutSharedGroupBuy(token, merchantId)
        : await payGroupBuyHost(token, merchantId)
  return result.ok ? groupBuyJson(result) : groupBuyJson({ error: result.error }, 400)
}
