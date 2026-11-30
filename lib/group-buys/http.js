// Feature: Group Buys | shared login check for the Group Buys API
import { cookies } from 'next/headers'
import { getSessionUser } from '@/lib/auth/session'
import { canOpen, MERCHANT_COOKIE } from '@/lib/access/rules'
import { canTakeUp } from '@/lib/promotions/rules'
import { findMerchantForUser } from '@/lib/data/merchant'

const noStore = { 'Cache-Control': 'private, no-store' }

/** @param {unknown} body @param {number} [status] */
export function groupBuyJson(body, status = 200) {
  return Response.json(body, { status, headers: noStore })
}

/**
 * The signed-in merchant for the Group Buys management API, with the same page and view-only rules as the
 * portal. JSON errors instead of redirects (this is an API).
 * @param {{write?: boolean}} options
 */
export async function getGroupBuyMerchant({ write = false } = {}) {
  const user = await getSessionUser()
  if (!user) return { error: groupBuyJson({ error: 'signed_out' }, 401) }
  const jar = await cookies()
  const merchant = await findMerchantForUser(user.id, jar.get(MERCHANT_COOKIE)?.value)
  if (!merchant) return { error: groupBuyJson({ error: 'signed_out' }, 401) }
  if (!canOpen(merchant, '/group-buys')) {
    return { error: groupBuyJson({ error: 'Group Buy settings are for the whole business, not one outlet.' }, 403) }
  }
  if (write && !canTakeUp(merchant)) {
    return { error: groupBuyJson({ error: 'You can look but not change group deals. The owner does that.' }, 403) }
  }
  return { merchant, user }
}
