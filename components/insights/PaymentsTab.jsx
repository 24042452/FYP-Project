// Feature: Insights | Payments tab: how customers pay and the fees
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { formatSGD } from '@/lib/money'
import { Panel } from '@/components/dashboard/Panel'
import { AnimatedMoney } from '@/components/dashboard/AnimatedMoney'
import { Change } from './OverviewTab'
import { MixOverTime } from './MixOverTime'
import { PayMix, colourFor } from './PayMix'
import { Suggestions } from './Suggestions'

// Section: Payment type bars | label, bar and figure for each payment type
/**
 * A row of label + bar + figure, for comparing payment types on one measure.
 * @param {{rows: {channel: string, label: string, value: number, text: string}[], testId?: string}} props
 */
function TypeBars({ rows, testId }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.channel} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[14px] sm:grid-cols-[7.5em_minmax(0,1fr)_auto]">
          <span className="truncate text-ink-2">{r.label}</span>
          {/* Phones: the bar gets its own line under the label and figure, so long figures never squeeze it. */}
          <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-mute-bg sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-hidden="true">
            <i className="insight-grow block h-full origin-left rounded-full" style={{ width: `${(r.value * 100) / max}%`, background: colourFor(r.channel) }} />
          </span>
          <span className="text-right text-ink tabular-nums sm:col-start-3">{r.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** @param {{children: React.ReactNode}} props */
const How = ({ children }) => <p className="m-0 -mt-1 mb-3 text-[13px] text-ink-3">How to read this: {children}</p>

/**
 * Payments: how customers pay (and how that changes week by week), average spend and failed payments per type,
 * NETS fees and refunds.
 * @param {{model: ReturnType<typeof import('@/lib/insights/payments').buildPaymentsModel>, suggestions: any[]}} props
 */
export function PaymentsTab({ model: m, suggestions }) {
  const failedPct = Math.round(m.failed.rate * 1000) / 10
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        {/* Section: How customers pay */}
        <Panel title="How customers pay" tech="Payment mix">
          {m.say ? <p className="m-0 -mt-1 mb-3 text-[15px] text-ink-2">{m.say}</p> : null}
          <PayMix mix={m.mix} />
        </Panel>
        {/* Section: How customers pay, week by week */}
        <Panel title="How customers pay, week by week" tech="Mix over time">
          <How>each bar is one week&apos;s sales (Monday to Sunday), split by payment type.</How>
          <MixOverTime overTime={m.overTime} />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Section: Average spend by payment type */}
        <Panel title="Average spend by payment type" tech="Per sale">
          <How>what one customer spends on average when paying each way.</How>
          <TypeBars rows={m.avgSpend.map((a) => ({ channel: a.channel, label: a.label, value: a.cents, text: formatSGD(a.cents) }))} />
        </Panel>
        {/* Section: Failed payments */}
        <Panel title="Failed payments" tech="Declined or timed out">
          <p className="m-0 -mt-1 mb-3 text-[15px] text-ink-2">
            <b className="text-ink">{failedPct}%</b> of payments failed ({m.failed.count.toLocaleString('en-SG')} in this period).
          </p>
          <TypeBars rows={m.failed.byChannel.map((c) => ({ channel: c.channel, label: c.label, value: c.rate, text: `${c.rate}%` }))} />
          {m.failed.reasons.length ? (
            <>
              {/* Section: Most common reasons */}
              <h3 className="m-0 mt-4 mb-2 text-[14px] font-semibold">Most common reasons</h3>
              <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-[14px]">
                {m.failed.reasons.map((r) => (
                  <li key={r.code}>
                    <span className="text-ink">{r.plain}</span> <span className="text-ink-3">({r.count.toLocaleString('en-SG')})</span>
                    <span className="block text-[13px] text-ink-2">{r.action}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          <Link href="/transactions?status=failed" className="mt-3 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-info no-underline hover:underline">
            See failed payments <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Panel>
        {/* Section: NETS fees */}
        <Panel title="NETS fees" tech="By payment type">
          <How>the fees NETS charged on each payment type, and what that is as a share of that type&apos;s sales.</How>
          <TypeBars testId="fee-rows" rows={m.fees.map((f) => ({ channel: f.channel, label: f.label, value: f.cents, text: `${formatSGD(f.cents)} · ${f.pctOfSales}% of sales` }))} />
          <p className="m-0 mt-3 text-[12px] text-ink-3">Sample rates in this prototype; real NETS rates are agreed with NETS.</p>
        </Panel>
        {/* Section: Refunds */}
        <Panel title="Refunds" tech="Money given back">
          <How>refunds made in this period, compared with the same number of days just before.</How>
          <p className="m-0 text-[28px] leading-[1.15] font-semibold tabular-nums">
            <AnimatedMoney text={formatSGD(m.refunds.cents)} countOnArrival />
          </p>
          <p className="m-0 mt-1 text-[14px] text-ink-2">
            {m.refunds.count} {m.refunds.count === 1 ? 'refund' : 'refunds'} · <Change change={m.refunds.change} costs />
          </p>
          <Link href="/disputes" className="mt-3 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-info no-underline hover:underline">
            See refunds <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Panel>
      </div>

      {/* Section: Suggestions */}
      <Suggestions items={suggestions.filter((s) => s.tab === 'payments')} title="Suggestions for your payments" />
    </div>
  )
}
