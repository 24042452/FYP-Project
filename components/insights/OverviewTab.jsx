// Feature: Insights | Overview tab: money in today and Day / Week / Month comparison
import Link from 'next/link'
import { formatSGD } from '@/lib/money'
import { insightsHref } from '@/lib/insights/links'
import { Panel } from '@/components/dashboard/Panel'
import { AnimatedMoney } from '@/components/dashboard/AnimatedMoney'
import { CompareBars } from './CompareBars'
import { PayMix } from './PayMix'
import { Suggestions } from './Suggestions'

const PERIODS = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
]

/** "Last Sunday" → "last Sunday", "Last week" → "last week"; month names stay as they are. @param {string} s */
const lowerLast = (s) => s.replace(/^Last /, 'last ')

// Section: Change in words | green for good news, red for bad (a rise in fees is bad)
/**
 * A change in words, coloured by whether it is good news. For fees a rise is not good news.
 * @param {{change: {text: string, dir: string}, costs?: boolean}} props
 */
export function Change({ change, costs = false }) {
  const good = change.dir === 'flat' || change.dir === 'new' ? null : (change.dir === 'up') !== costs
  return <span className={`text-[13px] font-semibold ${good === null ? 'text-ink-3' : good ? 'text-ok' : 'text-bad'}`}>{change.text}</span>
}

// Section: Figure tiles | Sales, Average spend, NETS fees
/** @param {{label: string, cents: number, change: {text: string, dir: string}, costs?: boolean, note: string}} props */
function Tile({ label, cents, change, costs, note }) {
  return (
    <div className="rounded-[10px] border border-line bg-white px-3 py-2.5">
      <p className="m-0 text-[13px] text-ink-2">{label}</p>
      <p className="m-0 mt-0.5 text-[17px] font-semibold tabular-nums">
        <AnimatedMoney text={formatSGD(cents)} />
      </p>
      <p className="m-0 mt-0.5">
        <Change change={change} costs={costs} /> <span className="text-[12px] text-ink-3">{note}</span>
      </p>
    </div>
  )
}

/**
 * Overview (layout C): money in today and how customers paid on the left; today, this week or this month against
 * the one before on the right; the top suggestions underneath.
 * @param {{model: any, suggestions: any[], period: string, range: string}} props `model` from buildOverviewModel
 */
export function OverviewTab({ model, suggestions, period, range }) {
  const { intake, compare } = model
  const vs = `vs ${lowerLast(compare.labels.before)}`
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        {/* Section: Money in today */}
        {intake ? (
          <Panel title="Money in today">
            <p className="m-0 -mt-2 mb-3 text-[13px] text-ink-3">All payments so far today, before NETS fees.</p>
            <p className="m-0 text-[30px] leading-[1.15] font-semibold tracking-[-0.02em] tabular-nums" data-testid="intake-amount">
              <AnimatedMoney text={formatSGD(intake.grossCents)} countOnArrival />
            </p>
            <p className="m-0 mt-1">
              <Change change={intake.change} />{' '}
              <span className="text-[13px] text-ink-3">
                vs {lowerLast(intake.beforeLabel)} at this time ({formatSGD(intake.beforeCents)})
              </span>
            </p>
            <p className="m-0 mt-1 text-[13px] text-ink-2">
              {intake.count} {intake.count === 1 ? 'sale' : 'sales'} so far
            </p>
            {/* Section: How customers paid today */}
            <h3 className="m-0 mt-5 mb-2 text-[14px] font-semibold">How customers paid today</h3>
            <PayMix mix={intake.mix} testId="today-mix" />
          </Panel>
        ) : null}

        {/* Section: Day / Week / Month comparison (Compared with before) */}
        <Panel
          title={model.title}
          action={
            model.intake ? (
              <nav aria-label="Compare by" className="inline-flex rounded-lg border border-line-strong bg-white p-0.5">
                {PERIODS.map((p) => (
                  <Link
                    key={p.key}
                    href={insightsHref({ tab: 'overview', period: p.key, range })}
                    aria-current={p.key === period ? 'true' : undefined}
                    className={`inline-flex min-h-10 items-center rounded-md px-3 text-[14px] font-semibold no-underline ${
                      p.key === period ? 'bg-nets-blue-soft text-info' : 'text-ink-2 hover:bg-page'
                    }`}
                  >
                    {p.label}
                  </Link>
                ))}
              </nav>
            ) : null
          }
        >
          <p className="m-0 -mt-1 mb-2 text-[13px] text-ink-3">{model.how}</p>
          {/* Section: Comparison bars */}
          <CompareBars bars={compare.bars} labels={compare.labels} ariaLabel={`${compare.labels.this} compared with ${compare.labels.before}`} testId="chart-compare" />
          {/* Section: Sales, Average spend and NETS fees tiles */}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3" data-testid="compare-tiles">
            <Tile label="Sales" cents={compare.tiles.sales.cents} change={compare.tiles.sales.change} note={vs} />
            <Tile label="Average spend" cents={compare.tiles.avgSpend.cents} change={compare.tiles.avgSpend.change} note={vs} />
            <Tile label="NETS fees" cents={compare.tiles.fees.cents} change={compare.tiles.fees.change} costs note={vs} />
          </div>
        </Panel>
      </div>

      {/* Section: Suggestions */}
      <Suggestions items={suggestions.slice(0, 3)} title="Suggestions" />
    </div>
  )
}
