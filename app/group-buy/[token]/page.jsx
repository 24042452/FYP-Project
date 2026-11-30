// Feature: Group Buys | public invite page a customer opens from the merchant's link
import { GroupBuyInvite } from '@/components/group-buys/GroupBuyInvite'

export const metadata = { title: 'Group Buy invite · NETS Merchant Portal', robots: { index: false } }
export const dynamic = 'force-dynamic'

// Public: a customer opens this from the merchant's invite link (no portal login; see middleware.js).
export default async function GroupBuyInvitePage({ params }) {
  const { token } = await params
  return <GroupBuyInvite token={token} />
}
