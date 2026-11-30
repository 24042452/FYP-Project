// Feature: Group Buys | the Group Buys page where a merchant creates group deals
import { requirePage } from '@/lib/data/merchant'
import { listGroupBuys } from '@/lib/data/groupBuys'
import { canTakeUp } from '@/lib/promotions/rules'
import { GroupBuysWorkspace } from '@/components/group-buys/GroupBuysWorkspace'

export const metadata = { title: 'Group Buys · Merchant Portal' }

export default async function GroupBuysPage() {
  // The merchant comes only from the session. Outlet managers are sent Home (a whole-business page).
  const merchant = await requirePage('/group-buys')
  const groups = await listGroupBuys(merchant.id)
  const canAct = canTakeUp(merchant)
  const note = canAct
    ? null
    : merchant.tier === 'hq' || merchant.role === 'hq_owner'
      ? 'You can look but not change group deals. The franchisee does that.'
      : 'You can look but not change group deals. The owner does that.'
  return <GroupBuysWorkspace merchantName={merchant.tradingName} readOnly={!canAct} note={note} initialGroups={groups} />
}
