// Feature: Group Buys | API to list and create the merchant's group deals
import { getGroupBuyMerchant, groupBuyJson } from '@/lib/group-buys/http'
import { createGroupBuy, listGroupBuys } from '@/lib/data/groupBuys'

export const runtime = 'nodejs'

// The merchant's own group deals (portal session needed; checked here, as the middleware lets /api/group-buys
// through for the public invite API).

export async function GET() {
  const result = await getGroupBuyMerchant()
  if (result.error) return result.error
  return groupBuyJson({ groups: await listGroupBuys(result.merchant.id) })
}

export async function POST(request) {
  const result = await getGroupBuyMerchant({ write: true })
  if (result.error) return result.error
  let input
  try {
    input = await request.json()
  } catch {
    return groupBuyJson({ error: 'Send the group deal details as JSON.' }, 400)
  }
  const created = await createGroupBuy(result.merchant.id, input, { hostName: result.user.name, userId: result.user.id })
  if (!created.ok) return groupBuyJson({ error: created.error }, 400)
  return groupBuyJson({ group: created.group }, 201)
}
