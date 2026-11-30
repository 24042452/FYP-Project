// Feature: Group Buys | merchant screen to create, share and close group deals
'use client'

import { useCallback, useEffect, useState } from 'react'
import { Copy, LockKeyhole, Users } from 'lucide-react'
import { formatSGD } from '@/lib/money'
import { Panel } from '@/components/dashboard/Panel'
import { Pill } from '@/components/dashboard/Pill'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-[15px] text-ink outline-none focus:border-nets-blue focus:ring-3 focus:ring-nets-blue-soft disabled:bg-page'
const secondaryButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line-strong bg-white px-3.5 text-[14px] font-semibold text-ink-2 hover:bg-page disabled:cursor-not-allowed disabled:opacity-50'
const primaryButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-nets-red px-4 text-[14px] font-semibold text-white hover:bg-nets-red-hover disabled:cursor-not-allowed disabled:opacity-50'

function moneyToCents(value, allowZero = false) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null
  const cents = Math.round(Number(value) * 100)
  return Number.isSafeInteger(cents) && (allowZero ? cents >= 0 : cents > 0) ? cents : null
}

function fieldError(error, fallback) {
  return error instanceof Error ? error.message : fallback
}

function Field({ label, hint, children }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[14px] font-medium text-ink-2">
      {label}
      {children}
      {hint ? <span className="text-[12px] font-normal text-ink-3">{hint}</span> : null}
    </label>
  )
}

// Section: Group status wording | Taking members, Ready to check out, Demo complete, Did not reach minimum
function groupStatus(group) {
  if (group.status === 'open') return { label: 'Taking members', tone: 'info' }
  if (group.status === 'locked') return { label: 'Ready to check out', tone: 'warn' }
  if (group.status === 'complete') return { label: 'Demo complete', tone: 'ok' }
  if (group.status === 'failed') return { label: 'Did not reach minimum', tone: 'bad' }
  return { label: 'Closed', tone: 'mute' }
}

/**
 * Group Buys (built by Lai Wei Jun Samuel): create a merchant-funded group deal and follow it. Saved in MySQL
 * through /api/group-buys; `initialGroups` comes from the server so the page shows them at once.
 * @param {{merchantName: string, readOnly: boolean, note?: string | null, initialGroups: any[]}} props
 */
export function GroupBuysWorkspace({ merchantName, readOnly, note = null, initialGroups }) {
  const [groups, setGroups] = useState(initialGroups)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState('Weekend group deal')
  const [flow, setFlow] = useState('split_link')
  const [minMembers, setMinMembers] = useState('2')
  const [maxMembers, setMaxMembers] = useState('4')
  const [durationMinutes, setDurationMinutes] = useState('120')
  const [hostItem, setHostItem] = useState('10.00')
  const [rewardType, setRewardType] = useState('tiered_percent')
  const [discountValue, setDiscountValue] = useState('10')
  const [fixedDiscount, setFixedDiscount] = useState('2.00')
  const [tierRates, setTierRates] = useState(['5', '10', '15'])
  const [hostVoucher, setHostVoucher] = useState('2.00')

  // Section: Load group deals | and refresh every 5 seconds
  const loadGroups = useCallback(async (quiet = false) => {
    try {
      const response = await fetch('/api/group-buys', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Group deals could not be loaded.')
      setGroups(data.groups)
      setError('')
    } catch (loadError) {
      if (!quiet) setError(fieldError(loadError, 'Group deals could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => loadGroups(true), 5000)
    return () => window.clearInterval(timer)
  }, [loadGroups])

  // Section: Create group deal | check the amounts, build the reward, then save
  async function createGroup(event) {
    event.preventDefault()
    setFormError('')
    setMessage('')
    const hostItemCents = moneyToCents(hostItem)
    const hostVoucherCents = moneyToCents(hostVoucher, true)
    const fixedCents = moneyToCents(fixedDiscount)
    const min = Number(minMembers)
    const max = Number(maxMembers)
    if (hostItemCents === null || hostVoucherCents === null || (rewardType === 'flat_fixed' && fixedCents === null)) {
      setFormError('Enter valid sample item, discount and host voucher amounts.')
      return
    }
    // Section: Reward | tiered, same percentage or same dollar discount
    let reward
    if (rewardType === 'flat_percent') {
      reward = { type: rewardType, value: Number(discountValue) }
    } else if (rewardType === 'flat_fixed') {
      reward = { type: rewardType, valueCents: fixedCents }
    } else {
      const rates = tierRates.slice(0, Math.max(1, Math.min(3, max - min + 1))).map(Number)
      const memberSteps = rates.map((_, index) => index === rates.length - 1 ? max : min + index)
      reward = {
        type: 'tiered_percent',
        tiers: rates.map((percent, index) => ({ members: memberSteps[index], percent })),
      }
    }
    const payload = {
      title,
      flow,
      minMembers: min,
      maxMembers: max,
      durationMinutes: Number(durationMinutes),
      hostItemCents,
      hostVoucherCents,
      reward,
    }
    // Section: Save the group deal
    setBusy(true)
    try {
      const response = await fetch('/api/group-buys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The group deal could not be created.')
      setMessage('Group deal created. Share its invite link with customers.')
      await loadGroups(true)
    } catch (createError) {
      setFormError(fieldError(createError, 'The group deal could not be created.'))
    } finally {
      setBusy(false)
    }
  }

  // Section: Host actions | Lock group, shared checkout, host payment
  async function runHostAction(group, action) {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const response = await fetch(`/api/group-buys/${encodeURIComponent(group.token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'That group action could not be completed.')
      setMessage(action === 'checkout' ? 'One shared demo checkout is complete.' : action === 'host-pay' ? 'Your demo payment is marked complete.' : 'The group is locked. No one else can join.')
      await loadGroups(true)
    } catch (actionError) {
      setError(fieldError(actionError, 'That group action could not be completed.'))
    } finally {
      setBusy(false)
    }
  }

  // Section: Copy invite link
  async function copyInvite(token) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/group-buy/${token}`)
      setMessage('Invite link copied. Share it with customers.')
      setError('')
    } catch (copyError) {
      setError(fieldError(copyError, 'The invite link could not be copied. Select and copy the link shown below.'))
    }
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Section: Group Buys heading */}
      <header>
        <p className="text-[14px] font-medium text-ink-2">Grow · Group discounts</p>
        <h1 className="mt-1 text-[26px] leading-tight font-bold sm:text-[28px]">Group Buys</h1>
        <p className="mt-1.5 max-w-[60rem] text-[15px] text-ink-2">
          Invite customers to join a deal. Your business funds the discount; NETS does not subsidise it.
        </p>
      </header>

      {/* Section: Demo note, view-only note and messages */}
      <div className="rounded-xl border border-info-line bg-info-bg px-4 py-3 text-[14px] text-info">
        Demo only for {merchantName}: sample items and payments are simulated. No real checkout, voucher, cashback, or inventory reservation happens.
      </div>
      {readOnly ? <div role="note" data-testid="view-only-note" className="rounded-lg border border-line bg-white px-4 py-3 text-[14px] text-ink-2">{note ?? 'You can look but not change group deals. The owner does that.'}</div> : null}
      {error ? <p role="alert" className="rounded-lg border border-bad-line bg-bad-bg px-4 py-3 text-[14px] text-bad">{error}</p> : null}
      {message ? <p role="status" className="rounded-lg border border-ok-line bg-ok-bg px-4 py-3 text-[14px] text-ok">{message}</p> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.2fr)]">
        {/* Section: Create a group deal */}
        <Panel title="Create a group deal" tech="Merchant-funded discount" caption="Set a minimum group size and a time limit.">
          <form className="flex flex-col gap-4" onSubmit={createGroup}>
            <Field label="Deal name">
              <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={60} required disabled={readOnly || busy} />
            </Field>
            <Field label="How customers check out">
              <select className={inputClass} value={flow} onChange={(event) => setFlow(event.target.value)} disabled={readOnly || busy}>
                <option value="split_link">Split link · each person pays separately</option>
                <option value="shared_cart">Shared cart · host checks out once</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Minimum people">
                <input className={inputClass} type="number" min="2" max="20" value={minMembers} onChange={(event) => setMinMembers(event.target.value)} required disabled={readOnly || busy} />
              </Field>
              <Field label="Maximum people" hint="Up to 20">
                <input className={inputClass} type="number" min="2" max="20" value={maxMembers} onChange={(event) => setMaxMembers(event.target.value)} required disabled={readOnly || busy} />
              </Field>
            </div>
            <Field label="Invite time limit" hint="5 minutes to 24 hours">
              <div className="flex items-center gap-2">
                <input className={inputClass} type="number" min="5" max="1440" value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} required disabled={readOnly || busy} />
                <span className="shrink-0 text-[14px] text-ink-3">minutes</span>
              </div>
            </Field>
            {/* Section: Reward style and discount */}
            <Field label="Reward style">
              <select className={inputClass} value={rewardType} onChange={(event) => setRewardType(event.target.value)} disabled={readOnly || busy}>
                <option value="tiered_percent">Tiered extra discount</option>
                <option value="flat_percent">Same percentage for everyone</option>
                <option value="flat_fixed">Same dollar discount for everyone</option>
              </select>
            </Field>
            {rewardType === 'flat_fixed' ? (
              <Field label="Discount per person ($)">
                <input className={inputClass} inputMode="decimal" value={fixedDiscount} onChange={(event) => setFixedDiscount(event.target.value)} required disabled={readOnly || busy} />
              </Field>
            ) : rewardType === 'flat_percent' ? (
              <Field label="Discount for everyone (%)" hint="1% to 100%">
                <input className={inputClass} type="number" min="1" max="100" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} required disabled={readOnly || busy} />
              </Field>
            ) : (
              <div className="rounded-lg border border-line bg-page p-3">
                <p className="text-[13px] font-semibold text-ink-2">Discount by group size</p>
                <p className="mt-1 text-[12px] text-ink-3">The first tier starts at the minimum; later tiers unlock as more people join.</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {tierRates.map((rate, index) => (
                    <Field key={index} label={`Tier ${index + 1} (%)`}>
                      <input className={inputClass} type="number" min="1" max="100" value={rate} onChange={(event) => {
                        setTierRates((current) => current.map((item, i) => i === index ? event.target.value : item))
                      }} disabled={readOnly || busy || (Number(maxMembers) - Number(minMembers) + 1 < index + 1)} />
                    </Field>
                  ))}
                </div>
              </div>
            )}
            {/* Section: Host sample item and host demo voucher */}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Host sample item ($)">
                <input className={inputClass} inputMode="decimal" value={hostItem} onChange={(event) => setHostItem(event.target.value)} required disabled={readOnly || busy} />
              </Field>
              <Field label="Host demo voucher ($)" hint="Merchant-funded, simulated">
                <input className={inputClass} inputMode="decimal" value={hostVoucher} onChange={(event) => setHostVoucher(event.target.value)} required disabled={readOnly || busy} />
              </Field>
            </div>
            {formError ? <p role="alert" className="text-[14px] text-bad">{formError}</p> : null}
            <button type="submit" className={primaryButton} disabled={readOnly || busy}>
              <Users className="size-4" aria-hidden="true" />
              {busy ? 'Working…' : 'Create group deal'}
            </button>
          </form>
        </Panel>

        {/* Section: Your group deals */}
        <Panel title="Your group deals" tech="Live demo status" caption="Invite links expire after the time limit.">
          {loading ? <p className="text-[14px] text-ink-3">Loading group deals…</p> : groups.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-strong bg-page p-5">
              <p className="font-semibold text-ink">No group deals yet</p>
              <p className="mt-1 text-[14px] text-ink-2">Create a deal, then share its invite link with customers.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {groups.map((group) => {
                const status = groupStatus(group)
                const inviteUrl = `/group-buy/${group.token}`
                const canLock = group.status === 'open' && group.activeMemberCount >= group.minMembers
                return (
                  <article key={group.id} className="rounded-xl border border-line bg-white p-4 sm:p-5" data-testid="group-buy-card">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words text-[17px] font-semibold text-ink">{group.title}</h3>
                        <p className="mt-1 text-[13px] text-ink-3">{group.flow === 'split_link' ? 'Each person pays separately' : 'One shared cart and checkout'}</p>
                      </div>
                      <Pill tone={status.tone}>{status.label}</Pill>
                    </div>
                    {/* Section: Group deal numbers | People, Group discount, Total due, Minimum */}
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-page p-3 sm:grid-cols-4">
                      <SmallMetric label="People" value={`${group.activeMemberCount} / ${group.maxMembers}`} />
                      <SmallMetric label="Group discount" value={formatSGD(group.pricing.discountCents)} />
                      <SmallMetric label="Total due" value={formatSGD(group.pricing.dueCents)} />
                      <SmallMetric label="Minimum" value={`${group.minMembers} people`} />
                    </div>
                    {/* Section: Invite link */}
                    <div className="mt-4 flex flex-col gap-2">
                      <label className="text-[13px] font-medium text-ink-2" htmlFor={`invite-${group.id}`}>Invite link</label>
                      <div className="flex min-w-0 gap-2">
                        <input id={`invite-${group.id}`} className={`${inputClass} min-w-0 text-[13px]`} value={inviteUrl} readOnly onFocus={(event) => event.target.select()} />
                        <button type="button" className={secondaryButton} onClick={() => copyInvite(group.token)} aria-label="Copy invite link">
                          <Copy className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Copy</span>
                        </button>
                      </div>
                    </div>
                    {/* Section: Members and what each pays */}
                    <ul className="mt-4 divide-y divide-line border-t border-line">
                      {group.pricing.members.map((member) => (
                        <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]">
                          <span className="font-medium text-ink">{member.name}{member.isHost ? ' · Host' : ''}</span>
                          <span className="text-ink-2">{formatSGD(member.baseCents)} → {formatSGD(member.dueCents)} · {member.paymentStatus.replace('_', ' ')}</span>
                        </li>
                      ))}
                    </ul>
                    {group.note ? <p className="mt-3 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-warn">{group.note}</p> : null}
                    {group.status === 'complete' && group.hostVoucherIssued ? (
                      <p className="mt-3 rounded-lg bg-ok-bg px-3 py-2 text-[14px] font-medium text-ok">Host reward: {formatSGD(group.hostVoucherCents)} merchant-funded demo voucher.</p>
                    ) : null}
                    {/* Section: Lock group and checkout buttons */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      {group.status === 'open' ? (
                        <button type="button" className={secondaryButton} onClick={() => runHostAction(group, 'lock')} disabled={readOnly || busy || !canLock}>
                          <LockKeyhole className="size-4" aria-hidden="true" /> Lock group
                        </button>
                      ) : null}
                      {group.status === 'locked' && group.flow === 'shared_cart' ? (
                        <button type="button" className={primaryButton} onClick={() => runHostAction(group, 'checkout')} disabled={readOnly || busy}>Simulate one shared checkout</button>
                      ) : null}
                      {group.status === 'locked' && group.flow === 'split_link' && group.pricing.members.some((member) => member.isHost && member.paymentStatus === 'pending') ? (
                        <button type="button" className={primaryButton} onClick={() => runHostAction(group, 'host-pay')} disabled={readOnly || busy}>Mark host demo payment</button>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </Panel>
      </div>
      <p className="text-[13px] text-ink-3">Group status refreshes every few seconds.</p>
    </div>
  )
}

function SmallMetric({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-ink-3">{label}</p>
      <p className="mt-0.5 break-words text-[15px] font-semibold tabular-nums text-ink">{value}</p>
    </div>
  )
}
