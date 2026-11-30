// Feature: Group Buys | what a customer sees and does on the invite page
'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatSGD } from '@/lib/money'
import { Pill } from '@/components/dashboard/Pill'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-[15px] text-ink outline-none focus:border-nets-blue focus:ring-3 focus:ring-nets-blue-soft'
const secondaryButton = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-line-strong bg-white px-4 text-[14px] font-semibold text-ink-2 hover:bg-page disabled:cursor-not-allowed disabled:opacity-50'
const primaryButton = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-nets-red px-4 text-[14px] font-semibold text-white hover:bg-nets-red-hover disabled:cursor-not-allowed disabled:opacity-50'

function moneyToCents(value) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null
  const cents = Math.round(Number(value) * 100)
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

// Section: Group status wording | Taking members, Group locked, Demo complete, Invite expired
function statusDetails(status) {
  if (status === 'open') return { label: 'Taking members', tone: 'info' }
  if (status === 'locked') return { label: 'Group locked', tone: 'warn' }
  if (status === 'complete') return { label: 'Demo complete', tone: 'ok' }
  if (status === 'failed') return { label: 'Invite expired', tone: 'bad' }
  return { label: 'Closed', tone: 'mute' }
}

// Section: Discount wording
function discountText(reward) {
  if (reward.type === 'flat_percent') return `${reward.value}% off each sample order`
  if (reward.type === 'flat_fixed') return `${formatSGD(reward.valueCents)} off each sample order`
  return reward.tiers.map((tier) => `${tier.members} people: ${tier.percent}%`).join(' · ')
}

/**
 * The public invite page a customer opens from the merchant's link (built by Lai Wei Jun Samuel). No portal
 * login: the guest's own access token is kept in this browser tab's sessionStorage.
 * @param {{token: string}} props
 */
export function GroupBuyInvite({ token }) {
  const [group, setGroup] = useState(null)
  const [memberId, setMemberId] = useState('')
  const [memberAccessToken, setMemberAccessToken] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [itemTitle, setItemTitle] = useState('My sample order')
  const [itemPrice, setItemPrice] = useState('12.00')
  const [extraItemTitle, setExtraItemTitle] = useState('')
  const [extraItemPrice, setExtraItemPrice] = useState('')

  // Section: Load the group | and check again every 5 seconds
  const loadGroup = useCallback(async (quiet = false) => {
    try {
      const response = await fetch(`/api/group-buys/${encodeURIComponent(token)}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'This group link could not be opened.')
      setGroup(data.group)
      setError('')
    } catch (loadError) {
      if (!quiet) setError(loadError instanceof Error ? loadError.message : 'This group link could not be opened.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    const key = `nets-group-buy-member:${token}`
    setMemberAccessToken(window.sessionStorage.getItem(`${key}:access`) ?? '')
    setMemberId(window.sessionStorage.getItem(`${key}:id`) ?? '')
    loadGroup()
    const timer = window.setInterval(() => loadGroup(true), 5000)
    return () => window.clearInterval(timer)
  }, [loadGroup, token])

  // Section: Send an action | join, pay, leave or add an item, then show the result
  async function sendAction(action, extras = {}) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const response = await fetch(`/api/group-buys/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extras }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'That group action could not be completed.')
      if (data.group) setGroup(data.group)
      if (action === 'join') {
        const key = `nets-group-buy-member:${token}`
        window.sessionStorage.setItem(`${key}:access`, data.memberAccessToken)
        window.sessionStorage.setItem(`${key}:id`, data.memberId)
        setMemberAccessToken(data.memberAccessToken)
        setMemberId(data.memberId)
        setMessage('You joined the demo group. No real payment details are needed.')
      } else if (action === 'pay') {
        setMessage('Your sample payment is marked complete. No money was charged.')
      } else if (action === 'cancel') {
        setMessage('You left the group. The remaining members’ sample prices were recalculated.')
      } else if (action === 'add-item') {
        setExtraItemTitle('')
        setExtraItemPrice('')
        setMessage('Sample item added to your order.')
      }
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'That group action could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  // Section: Who can do what | join, add items, pay, leave
  const currentMember = group?.members.find((member) => member.id === memberId)
  const activeMember = currentMember?.active ? currentMember : null
  const currentPrice = group?.pricing.members.find((member) => member.id === memberId)
  const status = group ? statusDetails(group.status) : null
  const canJoin = group?.status === 'open' && !activeMember && !currentMember
  const canAddItems = group?.status === 'open' && activeMember && Boolean(memberAccessToken)
  const canPay = group?.status === 'locked' && group.flow === 'split_link' && activeMember && currentMember.paymentStatus === 'pending'
  const canLeave = group?.status === 'locked' && group.flow === 'split_link' && activeMember && !activeMember.isHost

  // Section: Opening and unavailable messages
  if (loading) {
    return <main className="mx-auto max-w-2xl p-4 sm:py-10"><p className="text-[15px] text-ink-2">Opening group invite…</p></main>
  }
  if (!group) {
    return (
      <main className="mx-auto max-w-2xl p-4 sm:py-10">
        <h1 className="text-[26px] font-bold text-ink">Group invite unavailable</h1>
        <p role="alert" className="mt-2 text-[15px] text-bad">{error || 'This link may have expired.'}</p>
        <p className="mt-3 text-[14px] text-ink-3">Ask the merchant for a new invite link.</p>
      </main>
    )
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 p-4 sm:py-10">
      {/* Section: Group summary | title, discount, status, numbers and size bar */}
      <header className="rounded-2xl border border-line bg-white p-5 shadow-panel sm:p-7">
        <p className="text-[14px] font-medium text-ink-2">NETS Merchant Portal · Group Buy demo</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-[26px] leading-tight font-bold text-ink sm:text-[30px]">{group.title}</h1>
            <p className="mt-2 text-[15px] text-ink-2">{discountText(group.reward)}</p>
          </div>
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-page p-4 sm:grid-cols-4">
          <Metric label="People joined" value={`${group.activeMemberCount} / ${group.maxMembers}`} />
          <Metric label="Minimum" value={`${group.minMembers}`} />
          <Metric label="Group discount" value={formatSGD(group.pricing.discountCents)} />
          <Metric label="Total sample due" value={formatSGD(group.pricing.dueCents)} />
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-mute-bg" role="progressbar" aria-label="Group size progress" aria-valuemin={0} aria-valuemax={group.maxMembers} aria-valuenow={group.activeMemberCount}>
          <div className="h-full rounded-full bg-nets-blue transition-all" style={{ width: `${Math.min(100, group.activeMemberCount / group.maxMembers * 100)}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-ink-3">
          {group.flow === 'split_link' ? 'Each person checks out separately.' : 'Everyone adds items; the host checks out once.'}
          {group.status === 'open' ? ` Invite closes ${new Date(group.expiresAt).toLocaleString('en-SG')}.` : ''}
        </p>
      </header>

      {/* Section: Safe demo note and messages */}
      <div className="rounded-xl border border-info-line bg-info-bg px-4 py-3 text-[14px] text-info">
        This is a safe demo: no real payment, voucher, card number, QR code, or personal contact details are collected.
      </div>
      {error ? <p role="alert" className="rounded-lg border border-bad-line bg-bad-bg px-4 py-3 text-[14px] text-bad">{error}</p> : null}
      {message ? <p role="status" className="rounded-lg border border-ok-line bg-ok-bg px-4 py-3 text-[14px] text-ok">{message}</p> : null}
      {group.note ? <p className="rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-[14px] text-warn">{group.note} Any earlier payments shown here were simulated only.</p> : null}

      {/* Section: Join this group */}
      {canJoin ? (
        <section className="rounded-2xl border border-line bg-white p-5 shadow-panel sm:p-6">
          <h2 className="text-[18px] font-semibold text-ink">Join this group</h2>
          <p className="mt-1 text-[14px] text-ink-2">Use a display name and add a sample order. Do not enter real payment or contact details.</p>
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault()
            const amountCents = moneyToCents(itemPrice)
            if (amountCents === null) {
              setError('Enter a valid sample item price.')
              return
            }
            sendAction('join', { name, item: { title: itemTitle, amountCents } })
          }}>
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2 sm:col-span-2">
              Your display name
              <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={40} required />
            </label>
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
              Sample order
              <input className={inputClass} value={itemTitle} onChange={(event) => setItemTitle(event.target.value)} minLength={2} maxLength={60} required />
            </label>
            <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
              Sample price ($)
              <input className={inputClass} inputMode="decimal" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} required />
            </label>
            <button type="submit" className={`${primaryButton} sm:col-span-2`} disabled={busy}>{busy ? 'Joining…' : 'Join group'}</button>
          </form>
        </section>
      ) : null}

      {/* Section: Your sample order */}
      {canAddItems ? (
        <section className="rounded-2xl border border-line bg-white p-5 shadow-panel sm:p-6">
          <h2 className="text-[18px] font-semibold text-ink">Your sample order</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {activeMember.items.map((item, index) => <li key={`${item.title}-${index}`} className="flex justify-between gap-3 py-2.5 text-[14px]"><span>{item.title}</span><span className="font-medium tabular-nums">{formatSGD(item.amountCents)}</span></li>)}
          </ul>
          <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_9rem_auto]" onSubmit={(event) => {
            event.preventDefault()
            const amountCents = moneyToCents(extraItemPrice)
            if (amountCents === null) {
              setError('Enter a valid sample item price.')
              return
            }
            sendAction('add-item', { memberAccessToken, item: { title: extraItemTitle, amountCents } })
          }}>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
              Add another sample item
              <input className={inputClass} value={extraItemTitle} onChange={(event) => setExtraItemTitle(event.target.value)} minLength={2} maxLength={60} required />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
              Price ($)
              <input className={inputClass} inputMode="decimal" value={extraItemPrice} onChange={(event) => setExtraItemPrice(event.target.value)} required />
            </label>
            <button type="submit" className={`${secondaryButton} self-end`} disabled={busy}>Add item</button>
          </form>
        </section>
      ) : null}

      {/* Section: Your place in the group | Simulate my payment, Leave group */}
      {activeMember && currentPrice ? (
        <section className="rounded-2xl border border-line bg-white p-5 shadow-panel sm:p-6">
          <h2 className="text-[18px] font-semibold text-ink">Your place in the group</h2>
          <p className="mt-2 text-[14px] text-ink-2">
            {activeMember.name} · {formatSGD(currentPrice.baseCents)} sample order · {formatSGD(currentPrice.discountCents)} discount · <strong className="text-ink">{formatSGD(currentPrice.dueCents)} due</strong>
          </p>
          <p className="mt-1 text-[13px] text-ink-3">Sample payment status: {activeMember.paymentStatus.replace('_', ' ')}.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {canPay ? <button type="button" className={primaryButton} onClick={() => sendAction('pay', { memberAccessToken })} disabled={busy}>Simulate my payment</button> : null}
            {canLeave ? <button type="button" className={secondaryButton} onClick={() => sendAction('cancel', { memberAccessToken })} disabled={busy}>Leave group</button> : null}
          </div>
        </section>
      ) : null}

      {/* Section: Group outcome messages | left, locked, complete, expired, below minimum */}
      {currentMember && !currentMember.active ? (
        <p className="rounded-xl border border-line bg-white p-4 text-[14px] text-ink-2">You left this group. Your sample member record is inactive.</p>
      ) : null}

      {group.status === 'locked' && group.flow === 'shared_cart' ? (
        <p className="rounded-xl border border-line bg-white p-4 text-[14px] text-ink-2">The group is locked. The host will simulate one checkout for the shared cart.</p>
      ) : null}
      {group.status === 'complete' ? (
        <section className="rounded-xl border border-ok-line bg-ok-bg p-5 text-ok">
          <h2 className="font-semibold">Group deal complete</h2>
          <p className="mt-1 text-[14px]">This result is simulated only; no money was charged.</p>
          {group.hostVoucherIssued ? <p className="mt-2 text-[14px] font-medium">The host receives a {formatSGD(group.hostVoucherCents)} merchant-funded demo voucher.</p> : null}
        </section>
      ) : null}
      {group.status === 'failed' ? <p className="rounded-xl border border-bad-line bg-bad-bg p-4 text-[14px] text-bad">The invite expired before the minimum group size was reached.</p> : null}
      {group.status === 'locked' && group.activeMemberCount < group.minMembers ? (
        <p className="rounded-xl border border-warn-line bg-warn-bg p-4 text-[14px] text-warn">The group is below its minimum. The discount has been removed and active members pay the base sample price.</p>
      ) : null}

      {/* Section: People in this group */}
      <section className="rounded-2xl border border-line bg-white p-5 shadow-panel sm:p-6">
        <h2 className="text-[18px] font-semibold text-ink">People in this group</h2>
        <ul className="mt-3 divide-y divide-line">
          {group.members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14px]">
              <span className={member.active ? 'font-medium text-ink' : 'text-ink-3 line-through'}>{member.name}{member.isHost ? ' · Host' : ''}{member.active ? '' : ' · left'}</span>
              <span className="text-ink-2">{member.active ? member.paymentStatus.replace('_', ' ') : 'removed'}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-center text-[12px] text-ink-3">Demo only. No money is charged.</p>
    </main>
  )
}

function Metric({ label, value }) {
  return <div><p className="text-[12px] text-ink-3">{label}</p><p className="mt-0.5 text-[16px] font-semibold tabular-nums text-ink">{value}</p></div>
}
