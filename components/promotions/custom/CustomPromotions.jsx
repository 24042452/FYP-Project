// Feature: Promotions | Your own tab: build, test and track your own promotions
'use client'

import { useActionState, useEffect, useMemo, useState } from 'react'
import { Copy, Megaphone, Pause, Play, Plus } from 'lucide-react'
import { formatSGD } from '@/lib/money'
import {
  WEEKDAYS,
  applyPromotion,
  moneyInputToCents,
  ruleText,
  scheduleText,
  whatsAppShareUrl,
} from '@/lib/promotions/custom'
import {
  createCustomPromotionAction,
  simulateRedemptionAction,
  toggleCustomPromotionAction,
} from '@/app/(portal)/campaigns/custom-actions'
import { Panel } from '@/components/dashboard/Panel'
import { Pill } from '@/components/dashboard/Pill'
import { AnimatedMoney } from '@/components/dashboard/AnimatedMoney'

// "Create your own" promotions (built by Lai Wei Jun Samuel): the merchant sets the rule (percent, money off
// or a free item, minimum spend, days, hours, outlet), shares a code, tests a checkout and records simulated
// redemptions. Saved in MySQL through the server actions in app/(portal)/campaigns/custom-actions.js.

/** @typedef {import('@/lib/data/customPromotions').CustomPromotion & {canChange: boolean}} Row */

const inputClass =
  'min-h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-[15px] text-ink outline-none focus:border-nets-blue focus:ring-3 focus:ring-nets-blue-soft disabled:bg-page'
const secondaryButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-white px-3.5 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-page disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none'
const primaryButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-nets-red px-4 text-[14px] font-semibold text-white transition-colors hover:bg-nets-red-hover disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none'

/** @param {{label: string, hint?: string, children: React.ReactNode}} props */
function Field({ label, hint, children }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[14px] font-medium text-ink-2">
      {label}
      {children}
      {hint ? <span className="text-[12px] font-normal text-ink-3">{hint}</span> : null}
    </label>
  )
}

/** @param {{state: {ok: boolean, message: string} | null}} props */
function Answer({ state }) {
  if (!state) return null
  return state.ok ? (
    <p role="status" className="rounded-lg bg-ok-bg px-3 py-2 text-[14px] font-semibold text-ok">
      {state.message}
    </p>
  ) : (
    <p role="alert" className="rounded-lg bg-bad-bg px-3 py-2 text-[14px] font-medium text-bad">
      {state.message}
    </p>
  )
}

/**
 * The Create a promotion form. Checks run again on the server.
 * @param {{outlets: {id: string, name: string}[], lockedOutletId: string | null}} props
 */
export function CreatePromotionForm({ outlets, lockedOutletId }) {
  const [state, formAction, pending] = useActionState(createCustomPromotionAction, null)
  const [title, setTitle] = useState('')
  const [code, setCode] = useState('')
  const [discountType, setDiscountType] = useState('percent')
  const [selectedDays, setSelectedDays] = useState([0, 1, 2, 3, 4])

  // Section: Clear the form after saving
  useEffect(() => {
    if (state?.ok) {
      setTitle('')
      setCode('')
    }
  }, [state])

  const toggleDay = (day) =>
    setSelectedDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day].sort()))

  return (
    <form action={formAction} className="flex flex-col gap-3" data-testid="create-promotion-form">
      {/* Section: Promotion name */}
      <Field label="Promotion name">
        <input name="title" className={inputClass} maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example, Afternoon treat" required />
      </Field>
      {/* Section: Offer and discount amount */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Offer">
          <select name="discountType" className={inputClass} value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
            <option value="percent">Percent off</option>
            <option value="fixed">Money off</option>
            <option value="free_item">Free item</option>
          </select>
        </Field>
        <Field label={discountType === 'percent' ? 'Discount percent' : discountType === 'free_item' ? 'Item value' : 'Discount amount'}>
          <span className="relative">
            {discountType !== 'percent' ? <span className="absolute top-3 left-3 text-ink-3">$</span> : null}
            <input
              key={discountType}
              name="discountValue"
              className={`${inputClass} ${discountType === 'percent' ? '' : 'pl-7'}`}
              inputMode="decimal"
              defaultValue={discountType === 'percent' ? '10' : '5.00'}
              required
            />
          </span>
        </Field>
      </div>
      {/* Section: Minimum spend and Share code */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Minimum spend" hint="Set $0.00 for no minimum.">
          <span className="relative">
            <span className="absolute top-3 left-3 text-ink-3">$</span>
            <input name="minimumSpend" className={`${inputClass} pl-7`} inputMode="decimal" defaultValue="0.00" required />
          </span>
        </Field>
        <Field label="Share code" hint="Customers enter this at checkout.">
          <input
            name="code"
            className={`${inputClass} uppercase`}
            maxLength={16}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9_-]/gi, '').toUpperCase())}
            placeholder="Made from the name"
          />
        </Field>
      </div>
      {/* Section: Days it applies */}
      <fieldset className="rounded-lg border border-line p-3">
        <legend className="px-1 text-[14px] font-semibold text-ink-2">Days it applies</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WEEKDAYS.map((day, index) => (
            <label key={day} className="flex min-h-9 items-center gap-2 text-[13px] text-ink-2">
              <input type="checkbox" name="days" value={index} checked={selectedDays.includes(index)} onChange={() => toggleDay(index)} />
              {day}
            </label>
          ))}
        </div>
      </fieldset>
      {/* Section: Starts and Ends times */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts">
          <input name="startTime" className={inputClass} type="time" defaultValue="14:00" required />
        </Field>
        <Field label="Ends">
          <input name="endTime" className={inputClass} type="time" defaultValue="17:00" required />
        </Field>
      </div>
      {/* Section: Where it applies | outlet choice */}
      {outlets.length > 1 && !lockedOutletId ? (
        <Field label="Where it applies">
          <select name="outletId" className={inputClass} defaultValue="all">
            <option value="all">All outlets</option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {/* Section: Start promotion and Save as draft */}
      <Answer state={state} />
      <p className="text-[12px] leading-relaxed text-ink-3">The merchant funds the discount. Bank or issuer co-funding is not set up in this demo.</p>
      <button type="submit" name="status" value="active" className={primaryButton} disabled={pending}>
        <Plus size={16} aria-hidden="true" /> {pending ? 'Saving…' : 'Start promotion'}
      </button>
      <button type="submit" name="status" value="draft" className={secondaryButton} disabled={pending}>
        Save as draft
      </button>
    </form>
  )
}

/** @param {{label: string, value: React.ReactNode, note: string}} props */
function Metric({ label, value, note }) {
  return (
    <div className="flex flex-col gap-1 px-4 py-4 sm:px-5">
      <span className="text-[14px] font-medium text-ink-2">{label}</span>
      <span className="text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] tabular-nums">{value}</span>
      <span className="text-[13px] text-ink-3">{note}</span>
    </div>
  )
}

/** @param {{label: string, value: string}} props */
function SmallMetric({ label, value }) {
  return (
    <div>
      <p className="text-[12px] text-ink-3">{label}</p>
      <p className="mt-0.5 text-[14px] font-semibold tabular-nums">{value}</p>
    </div>
  )
}

/** @param {{rows: Row[]}} props */
export function CustomStats({ rows }) {
  // Section: Your own promotion results | Active promotions, Redemptions, Estimated extra sales
  return (
    <section
      aria-label="Your own promotion results"
      className="grid grid-cols-1 divide-y divide-line rounded-xl border border-line bg-white shadow-panel sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      data-testid="promotion-stats"
    >
      <Metric label="Active promotions" value={String(rows.filter((r) => r.status === 'active').length)} note="Across this business" />
      <Metric label="Redemptions" value={String(rows.reduce((s, r) => s + r.redemptions, 0))} note="Sample and simulated" />
      <Metric
        label="Estimated extra sales"
        value={<AnimatedMoney text={formatSGD(rows.reduce((s, r) => s + r.estimatedExtraCents, 0))} countOnArrival />}
        note="Illustrative, not causal proof"
      />
    </section>
  )
}

/**
 * The list of the merchant's own promotions and the checkout tester.
 * @param {{rows: Row[], outlets: {id: string, name: string}[], canAct: boolean}} props
 */
export function CustomList({ rows, outlets, canAct }) {
  const [toggleState, toggleAction, togglePending] = useActionState(toggleCustomPromotionAction, null)
  const [simState, simAction, simPending] = useActionState(simulateRedemptionAction, null)
  const [copyMessage, setCopyMessage] = useState('')
  // The checkout tester starts on the first active promotion (a paused one would only say "not active").
  const [selectedId, setSelectedId] = useState((rows.find((r) => r.status === 'active') ?? rows[0])?.id ?? '')
  const action = <span className="text-[13px] text-ink-3">{rows.length} offers</span>
  const [basket, setBasket] = useState('40.00')
  const [testDay, setTestDay] = useState(1)
  const [testTime, setTestTime] = useState('15:00')

  const selected = rows.find((r) => r.id === selectedId) ?? rows[0]
  const basketCents = moneyInputToCents(basket)
  const preview = useMemo(() => {
    if (!selected || basketCents === null) return null
    return applyPromotion(selected, basketCents, { dayOfWeek: testDay, time: testTime })
  }, [basketCents, selected, testDay, testTime])

  // Section: Copy code
  async function copyCode(value) {
    setCopyMessage('')
    try {
      await navigator.clipboard.writeText(value)
      setCopyMessage(`Copied ${value}.`)
    } catch {
      setCopyMessage('Could not copy the code. Select and copy it instead.')
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Section: Your promotions */}
      <Panel title="Your promotions" tech="Share the code in-store or on WhatsApp" action={action}>
        <div className="flex flex-col gap-3">
          {toggleState && !toggleState.ok ? <Answer state={toggleState} /> : null}
          {copyMessage ? (
            <p role="status" aria-live="polite" className="text-[14px] text-ink-2">
              {copyMessage}
            </p>
          ) : null}
          {rows.map((item) => (
            <article
              key={item.id}
              data-testid="custom-promotion"
              className={`rounded-xl border p-4 transition-shadow duration-200 motion-reduce:transition-none ${selected?.id === item.id ? 'border-nets-blue ring-2 ring-nets-blue-soft' : 'border-line'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] font-semibold">{item.title}</h3>
                    <Pill tone={item.status === 'active' ? 'ok' : item.status === 'paused' ? 'mute' : 'info'}>
                      {item.status === 'active' ? 'Active' : item.status === 'paused' ? 'Paused' : 'Draft'}
                    </Pill>
                    {item.sample ? <Pill tone="warn">Sample results</Pill> : null}
                  </div>
                  <p className="mt-1 text-[14px] text-ink-2">
                    {ruleText(item, formatSGD)}
                    {item.minSpendCents > 0 ? ` on ${formatSGD(item.minSpendCents)}+` : ''} · {scheduleText(item)}
                  </p>
                  <p className="mt-1 text-[13px] text-ink-3">
                    {item.outletId ? (outlets.find((o) => o.id === item.outletId)?.name ?? 'One outlet') : 'All outlets'}
                  </p>
                </div>
                {/* Section: Try this offer and Pause / Activate buttons */}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryButton} onClick={() => setSelectedId(item.id)}>
                    Try this offer
                  </button>
                  {canAct && item.canChange ? (
                    <form action={toggleAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <button type="submit" className={secondaryButton} disabled={togglePending} aria-label={`${item.status === 'active' ? 'Pause' : 'Activate'} ${item.title}`}>
                        {item.status === 'active' ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                        {item.status === 'active' ? 'Pause' : 'Activate'}
                      </button>
                    </form>
                  ) : null}
                </div>
              </div>
              {/* Section: Promotion numbers | Redemptions, Sales with offer, Avg spend, Typical spend */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-4">
                <SmallMetric label="Redemptions" value={String(item.redemptions)} />
                <SmallMetric label="Sales with offer" value={formatSGD(item.salesCents)} />
                <SmallMetric label="Avg spend with offer" value={formatSGD(item.averageSpendCents)} />
                <SmallMetric label="Typical spend" value={formatSGD(item.typicalSpendCents)} />
              </div>
              {/* Section: Copy code and Share on WhatsApp */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-page px-2.5 py-1 font-mono text-[14px] font-semibold tracking-wide">{item.code}</span>
                <button type="button" className={secondaryButton} onClick={() => copyCode(item.code)}>
                  <Copy size={15} aria-hidden="true" /> Copy code
                </button>
                <a className="inline-flex min-h-11 items-center px-2 text-[14px] font-semibold text-nets-blue-hover" href={whatsAppShareUrl(item.code)} target="_blank" rel="noreferrer">
                  Share on WhatsApp
                </a>
              </div>
            </article>
          ))}
          {rows.length === 0 ? <p className="rounded-lg bg-page px-4 py-6 text-center text-[14px] text-ink-2">No promotions yet. Create one to start.</p> : null}
        </div>
      </Panel>

      {/* Section: Try a checkout */}
      {selected ? (
        <Panel title="Try a checkout" tech="Simulated rule check">
          <p className="mb-4 text-[14px] text-ink-2">
            Choose a basket and checkout time to see whether <b className="text-ink">{selected.title}</b> applies.
          </p>
          <form action={simAction}>
            <input type="hidden" name="id" value={selected.id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Basket total">
                <span className="relative">
                  <span className="absolute top-3 left-3 text-ink-3">$</span>
                  <input name="basket" aria-label="Basket total" className={`${inputClass} pl-7`} inputMode="decimal" value={basket} onChange={(e) => setBasket(e.target.value)} />
                </span>
              </Field>
              <Field label="Checkout day">
                <select name="day" aria-label="Checkout day" className={inputClass} value={testDay} onChange={(e) => setTestDay(Number(e.target.value))}>
                  {WEEKDAYS.map((day, index) => (
                    <option key={day} value={index}>
                      {day}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Checkout time">
                <input name="time" aria-label="Checkout time" type="time" className={inputClass} value={testTime} onChange={(e) => setTestTime(e.target.value)} />
              </Field>
            </div>
            {/* Section: Checkout result | eligible or the reason it does not apply */}
            {preview ? (
              <div className="mt-4 rounded-lg bg-page p-3" aria-live="polite" data-testid="promotion-preview">
                {preview.eligible ? (
                  <p className="text-[14px] font-semibold text-ok">
                    Eligible: {formatSGD(preview.discountCents)} off · customer pays {formatSGD(preview.customerPaysCents)}
                  </p>
                ) : (
                  <p className="text-[14px] font-medium text-ink-2">{preview.reason}</p>
                )}
              </div>
            ) : (
              <p role="alert" className="mt-3 text-[14px] text-bad">
                Enter a valid basket total.
              </p>
            )}
            <div className="mt-3">
              <Answer state={simState} />
            </div>
            {/* Section: Simulate redemption */}
            <button type="submit" className={`${primaryButton} mt-4`} disabled={!canAct || !selected.canChange || !preview?.eligible || simPending}>
              <Megaphone size={16} aria-hidden="true" /> {simPending ? 'Recording…' : 'Simulate redemption'}
            </button>
          </form>
        </Panel>
      ) : null}
    </div>
  )
}

// Section: Understand the results | what each number means
export function UnderstandResults() {
  return (
    <Panel title="Understand the results" tech="Use as a guide">
      <div className="flex flex-col gap-3 text-[14px] text-ink-2">
        <p>
          <b className="text-ink">Sales with offer</b> are basket totals where a code was used.
        </p>
        <p>
          <b className="text-ink">Typical spend</b> is the sample comparison before the offer.
        </p>
        <p>
          <b className="text-ink">Estimated extra sales</b> is a demo estimate, not proof the offer caused the increase. A real result needs a fair comparison group.
        </p>
      </div>
    </Panel>
  )
}
