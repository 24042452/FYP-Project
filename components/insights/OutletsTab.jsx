// Feature: Insights | Outlets tab: compare each outlet
import { formatSGD } from '@/lib/money'
import { Panel } from '@/components/dashboard/Panel'
import { Pill } from '@/components/dashboard/Pill'
import { Change } from './OverviewTab'
import { OutletLines } from './OutletLines'
import { Legend } from './CompareBars'
import { colourFor } from './PayMix'
import { Suggestions } from './Suggestions'

const COLS = 'sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,0.7fr)]'

// Section: Table cell | the figure's name shows on phones only
/** @param {{label: string, children: React.ReactNode}} props One figure: its name shows on phones only (the header row names it on wider screens). */
function Cell({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3 sm:block">
      <span className="text-[13px] text-ink-3 sm:hidden">{label}</span>
      <span className="text-[14px] tabular-nums sm:text-[15px]">{children}</span>
    </div>
  )
}

/**
 * Outlets (a business with several outlets, "All outlets"): a comparison table (a card per outlet on phones),
 * sales by week per outlet, how customers pay at each outlet, and the outlet suggestions.
 * @param {{model: ReturnType<typeof import('@/lib/insights/outlets').buildOutletsModel>, suggestions: any[]}} props
 */
export function OutletsTab({ model: m, suggestions }) {
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Section: How each outlet is doing */}
      <Panel title="How each outlet is doing" tech="Outlet comparison">
        {m.say ? <p className="m-0 -mt-1 mb-1 text-[15px] text-ink-2">{m.say}</p> : null}
        <p className="m-0 mb-3 text-[13px] text-ink-3">
          How to read this: each outlet&apos;s sales over the period, compared with the same number of days just before. &quot;Needs a look&quot;: sales down 10% or more, or more than 5% of payments failed.
        </p>
        {/* Section: Table header row */}
        <div className={`hidden gap-3 border-b border-line pb-2 text-[13px] font-semibold text-ink-3 sm:grid ${COLS}`} aria-hidden="true">
          <span>Outlet</span>
          <span>Sales</span>
          <span>Change</span>
          <span>Sales count</span>
          <span>Average spend</span>
          <span>Failed</span>
        </div>
        {/* Section: Outlet rows (Top outlet, Needs a look) */}
        <ul className="m-0 flex list-none flex-col p-0" data-testid="outlet-table">
          {m.rows.map((o, i) => (
            <li
              key={o.id}
              data-testid="outlet-row"
              style={{ animationDelay: `${i * 80}ms` }}
              className={`insight-in grid gap-2 border-b border-line py-3 last:border-b-0 sm:items-center sm:gap-3 ${COLS}`}
            >
              <div className="min-w-0">
                <p className="m-0 flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                  <span className="break-words">{o.name}</span>
                  {o.tags.includes('top') ? <Pill tone="ok">Top outlet</Pill> : null}
                  {o.tags.includes('needs_look') ? <Pill tone="warn">Needs a look</Pill> : null}
                </p>
                <p className="m-0 mt-0.5 text-[13px] text-ink-3">
                  {o.why ?? (o.busiestDay ? `Busiest on ${o.busiestDay}` : 'No sales in this period')}
                </p>
              </div>
              <Cell label="Sales">
                {formatSGD(o.grossCents)} <span className="block text-[12px] text-ink-3 max-sm:inline">{o.sharePct}% of sales</span>
              </Cell>
              <Cell label="Change">
                <Change change={o.change} />
              </Cell>
              <Cell label="Sales count">{o.successes.toLocaleString('en-SG')}</Cell>
              <Cell label="Average spend">{formatSGD(o.avgSpendCents)}</Cell>
              <Cell label="Failed">
                <span className={o.failedRate > 5 ? 'font-semibold text-bad' : ''}>{o.failedRate}%</span>
              </Cell>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Section: Sales by week */}
        <Panel title="Sales by week" tech="One line per outlet">
          <p className="m-0 -mt-1 mb-2 text-[13px] text-ink-3">How to read this: each line is one outlet; each point is a week&apos;s sales (weeks start on Monday).</p>
          <OutletLines lines={m.lines} />
        </Panel>
        {/* Section: How customers pay at each outlet */}
        <Panel title="How customers pay at each outlet" tech="Payment mix">
          <p className="m-0 -mt-1 mb-2 text-[13px] text-ink-3">How to read this: each bar is one outlet&apos;s sales, split by payment type.</p>
          <div className="mb-3">
            <Legend
              items={[...new Map(m.mix.flatMap((o) => o.parts).map((p) => [p.channel, { label: p.label, colour: colourFor(p.channel) }])).values()]}
            />
          </div>
          <ul className="m-0 flex list-none flex-col gap-4 p-0" data-testid="outlet-mix">
            {m.mix.map((o) => (
              <li key={o.id}>
                <p className="m-0 mb-1.5 text-[14px] font-semibold">{o.name}</p>
                <div className="flex h-3 overflow-hidden rounded-full bg-mute-bg" aria-hidden="true">
                  {o.parts.map((p) => (
                    <i key={p.channel} className="insight-grow block h-full origin-left" style={{ width: `${p.pct}%`, background: colourFor(p.channel) }} />
                  ))}
                </div>
                <p className="m-0 mt-1.5 text-[13px] text-ink-2">
                  {o.parts.length ? o.parts.map((p) => `${p.label} ${p.pct}%`).join(' · ') : 'No sales in this period'}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Section: Suggestions */}
      <Suggestions items={suggestions.filter((s) => s.tab === 'outlets')} title="Suggestions for your outlets" />
    </div>
  )
}
