// Feature: Offers | Voucher partners tab: split-payment preview
'use client'

import { useState } from 'react'
import { Gift, WalletCards } from 'lucide-react'
import { formatSGD } from '@/lib/money'
import { moneyInputToCents } from '@/lib/promotions/custom'
import { Panel } from '@/components/dashboard/Panel'
import { Pill } from '@/components/dashboard/Pill'

// Voucher partners (built by Lai Wei Jun Samuel): two made-up issuers and a preview of one bill split between
// a voucher and a NETS payment. Nothing is saved or sent anywhere; no issuer API is called.

// Section: Demo voucher issuers | made-up partners with sample balances
const DEMO_ISSUERS = [
  { id: 'citysquare', name: 'CitySquare Mall Gift Card', category: 'Shopping mall', flow: 'Balance check · partial redemption', sampleBalanceCents: 5000 },
  { id: 'kopi-corner', name: 'Kopi Corner eVoucher', category: 'Food and beverage', flow: 'Voucher · NETS split payment', sampleBalanceCents: 2500 },
]

const inputClass =
  'min-h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-[15px] text-ink outline-none focus:border-nets-blue focus:ring-3 focus:ring-nets-blue-soft'
const secondaryButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-white px-3.5 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-page motion-reduce:transition-none'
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

export function VoucherSplit() {
  const [voucherTotal, setVoucherTotal] = useState('80.00')
  const [voucherBalance, setVoucherBalance] = useState('50.00')
  const [selectedIssuerId, setSelectedIssuerId] = useState(DEMO_ISSUERS[0].id)
  const [voucherTender, setVoucherTender] = useState('NETS QR')
  const [simulated, setSimulated] = useState(false)

  // Section: Split maths | the voucher pays up to its balance, NETS pays the rest
  const billCents = moneyInputToCents(voucherTotal)
  const balanceCents = moneyInputToCents(voucherBalance, { allowZero: true })
  const issuer = DEMO_ISSUERS.find((i) => i.id === selectedIssuerId) ?? DEMO_ISSUERS[0]
  const redeemedCents = billCents === null || balanceCents === null ? 0 : Math.min(billCents, balanceCents)
  const remainderCents = billCents === null ? 0 : billCents - redeemedCents

  function selectIssuer(next) {
    setSelectedIssuerId(next.id)
    setVoucherBalance((next.sampleBalanceCents / 100).toFixed(2))
    setSimulated(false)
  }

  return (
    <div className="flex flex-col gap-5" data-testid="voucher-partners">
      <section aria-label="Voucher integration status" className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Section: Connected issuer voucher network */}
        <Panel title="Connected issuer voucher network" tech="Demo view">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-nets-blue-soft p-3">
            <div>
              <p className="font-semibold text-nets-blue-hover">2 issuer connections for this demo</p>
              <p className="mt-1 text-[13px] text-ink-2">A preview of how issuer partners could appear in the portal.</p>
            </div>
            <Pill tone="info">Connected · demo</Pill>
          </div>
          {/* Section: Issuer cards | Use in split example */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {DEMO_ISSUERS.map((item) => {
              const selected = selectedIssuerId === item.id
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border p-4 transition-shadow duration-200 motion-reduce:transition-none ${selected ? 'border-nets-blue ring-2 ring-nets-blue-soft' : 'border-line'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-page text-nets-blue">
                        <Gift size={19} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-semibold">{item.name}</h3>
                        <p className="mt-0.5 text-[13px] text-ink-3">{item.category} · Demo issuer</p>
                      </div>
                    </div>
                    <Pill tone="info">Demo</Pill>
                  </div>
                  <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-[13px]">
                    <span className="text-ink-3">Example voucher balance</span>
                    <span className="font-semibold tabular-nums">{formatSGD(item.sampleBalanceCents)}</span>
                  </div>
                  <p className="mt-2 text-[13px] text-ink-2">Example flow: {item.flow}</p>
                  <button
                    type="button"
                    className={`${selected ? primaryButton : secondaryButton} mt-3 w-full`}
                    aria-label={`Use ${item.name} in split example`}
                    aria-pressed={selected}
                    onClick={() => selectIssuer(item)}
                  >
                    {selected ? 'Selected for split example' : 'Use in split example'}
                  </button>
                </article>
              )
            })}
          </div>
          <div className="mt-4 rounded-lg border border-line bg-page p-3 text-[13px] text-ink-2">
            This connected state and the balances are simulated. No issuer API is called; a real connection would need an issuer agreement, supported terminal
            flow and provider onboarding. The issuer, not NETS, would check balance, expiry and redemption.
          </div>
        </Panel>
        {/* Section: Keep the money clear */}
        <Panel title="Keep the money clear" tech="Separate reconciliation">
          <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[14px] text-ink-2">
            <li>
              <b className="text-ink">Voucher amount:</b> record against the issuer settlement.
            </li>
            <li>
              <b className="text-ink">Remaining tender:</b> record on its normal NETS payout.
            </li>
            <li>
              <b className="text-ink">No double count:</b> both lines belong to one customer sale.
            </li>
          </ul>
        </Panel>
      </section>

      {/* Section: Try a split-payment example */}
      <Panel title="Try a split-payment example" tech="Demo only">
        <p className="mb-4 text-[14px] text-ink-2">Change the sample basket and voucher balance. No card number or QR is collected and no money is moved.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Bill total" hint="Example: $80.00">
            <span className="relative">
              <span className="absolute top-3 left-3 text-ink-3">$</span>
              <input aria-label="Bill total" className={`${inputClass} pl-7`} inputMode="decimal" value={voucherTotal} onChange={(e) => { setVoucherTotal(e.target.value); setSimulated(false) }} />
            </span>
          </Field>
          <Field label={`${issuer.name} sample balance`} hint="Demo balance only; it is not fetched from the issuer.">
            <span className="relative">
              <span className="absolute top-3 left-3 text-ink-3">$</span>
              <input aria-label={`${issuer.name} sample balance`} className={`${inputClass} pl-7`} inputMode="decimal" value={voucherBalance} onChange={(e) => { setVoucherBalance(e.target.value); setSimulated(false) }} />
            </span>
          </Field>
          <Field label="Pay the rest with">
            <select aria-label="Pay the rest with" className={inputClass} value={voucherTender} onChange={(e) => setVoucherTender(e.target.value)}>
              <option>NETS QR</option>
              <option>NETS card</option>
            </select>
          </Field>
        </div>
        {/* Section: Amount check | asks for valid amounts */}
        {billCents === null || balanceCents === null ? (
          <p role="alert" className="mt-3 text-[14px] font-medium text-bad">
            Enter valid amounts using up to two decimal places.
          </p>
        ) : null}
        <button type="button" className={`${primaryButton} mt-4`} disabled={billCents === null || balanceCents === null} onClick={() => setSimulated(true)}>
          <WalletCards size={17} aria-hidden="true" /> Simulate the split
        </button>

        {/* Section: Split result | Issuer voucher plus the rest on NETS */}
        {simulated && billCents !== null && balanceCents !== null ? (
          <div
            className="mt-5 grid animate-in gap-4 rounded-xl border border-line bg-page p-4 duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none sm:grid-cols-[1fr_auto_1fr] sm:items-center"
            aria-live="polite"
            data-testid="split-payment-result"
          >
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-[13px] font-medium text-ink-3">Issuer voucher</p>
              <p className="mt-1 text-[28px] leading-[1.15] font-semibold tabular-nums">{formatSGD(redeemedCents)}</p>
              <p className="text-[13px] text-ink-2">{issuer.name} · simulated redemption</p>
            </div>
            <span className="text-center text-[14px] font-semibold text-ink-3">+</span>
            <div className="rounded-lg border border-line bg-white p-3">
              <p className="text-[13px] font-medium text-ink-3">{voucherTender}</p>
              <p className="mt-1 text-[28px] leading-[1.15] font-semibold tabular-nums">{formatSGD(remainderCents)}</p>
              <p className="text-[13px] text-ink-2">Settles on the normal NETS payout</p>
            </div>
            <p className="text-[14px] font-semibold sm:col-span-3 sm:text-right">
              One sale: {formatSGD(billCents)} · two clear tender lines
            </p>
          </div>
        ) : null}
      </Panel>

      {/* Section: Concept only note */}
      <p className="text-[12px] leading-relaxed text-ink-3">
        Concept only. Actual voucher acceptance depends on issuer and terminal integrations, provider contracts, settlement design and compliance review. Do not enter real
        card details here.
      </p>
    </div>
  )
}
