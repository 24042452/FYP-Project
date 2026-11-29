import { InsightBars } from './InsightBars'
import { Panel } from '@/components/dashboard/Panel'
import { Suggestions } from './Suggestions'
import { HeatGrid } from './HeatGrid'

const FINDING_COLS = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3' }

/** @param {{say: string}} props */
const Say = ({ say }) => (say ? <p className="m-0 mb-1 text-[15px] text-ink-2">{say}</p> : null)

/**
 * Sales patterns: what we noticed, then when the business is busy and how it trends.
 * @param {{model: any, suggestions: any[]}} props `model` from buildInsightsModel
 */
export function PatternsTab({ model: m, suggestions }) {
  const current = m.trend.bars.find((b) => b.partial)
  const monthNow = current ? current.value.split(' so far')[0] : 'this month'
  const trendBars = m.estimate
    ? [
        ...m.trend.bars,
        {
          key: 'estimate', label: 'Est.', grossCents: m.estimate.cents, estimate: true,
          top: `$${(m.estimate.cents / 100000).toFixed(1)}k`,
          value: `${monthNow} estimate: about $${Math.round(m.estimate.cents / 100).toLocaleString('en-SG')} (${m.estimate.label.toLowerCase()})`,
        },
      ]
    : m.trend.bars
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section aria-label="What we noticed" className={`grid gap-3 ${FINDING_COLS[m.findings.length] ?? 'md:grid-cols-3'}`} data-testid="insight-findings">
        {m.findings.map((f, i) => (
          <div
            key={f.title}
            style={{ animationDelay: `${i * 90}ms` }}
            className={`insight-in rounded-[10px] border border-line border-l-4 bg-white px-4 py-3 shadow-panel ${f.tone === 'tip' ? 'border-l-warn' : 'border-l-nets-blue'}`}
          >
            <p className="m-0 text-[15px] font-semibold">
              {f.tone === 'tip' ? <span className="sr-only">Idea: </span> : null}
              {f.title}
            </p>
            <p className="m-0 mt-1 text-[14px] text-ink-2">{f.text}</p>
          </div>
        ))}
      </section>

      <Panel title="When you're busy" tech="Average sales by weekday and hour">
        <p className="m-0 -mt-1 mb-3 text-[13px] text-ink-3">How to read this: each square is one hour on one weekday. The darker it is, the more you sell then on average.</p>
        <HeatGrid hours={m.heat.hours} cells={m.heat.cells} />
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Sales by month" tech="Revenue trend, last 6 months">
          <Say say={m.trend.say} />
          <InsightBars bars={trendBars} ariaLabel="Sales by month" testId="chart-months" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">
            {m.trend.note}
            {m.estimate ? ` Dashed bar: estimate for ${monthNow} (not a promise).` : ''}
          </p>
        </Panel>
        <Panel title="Average spend" tech="Per sale, by weekday">
          <Say say={m.avgSpend.say} />
          <InsightBars bars={m.avgSpend.bars} ariaLabel="Average spend per sale by weekday" testId="chart-avg-spend" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: what one customer spends on average, on each day of the week.</p>
        </Panel>
        <Panel title="Best days" tech="Average sales per weekday">
          <Say say={m.days.say} />
          <InsightBars bars={m.days.bars} ariaLabel="Average sales per weekday" testId="chart-days" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: what you sell on an average Monday, Tuesday and so on. Darker bars: your best days.</p>
        </Panel>
        <Panel title="Busiest hours" tech="Sales by hour">
          <Say say={m.hours.say} />
          <InsightBars bars={m.hours.bars} ariaLabel="Share of sales by hour" testId="chart-hours" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: all sales in each hour of the day, added up over the period. Darker bars: your busiest times.</p>
        </Panel>
      </div>

      {m.outlets.rows.length > 0 ? (
        <Panel title="Sales by outlet" tech="Outlet comparison">
          <div className="mb-4">
            <Say say={m.outlets.say} />
          </div>
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0" data-testid="outlet-bars">
            {m.outlets.rows.map((o) => (
              <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_3.2em] items-center gap-x-3 gap-y-1.5 text-[15px] sm:grid-cols-[14em_minmax(0,1fr)_7em_3.2em]">
                <span className="truncate">{o.name}</span>
                <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-mute-bg sm:col-span-1 sm:row-start-1 sm:col-start-2" aria-hidden="true">
                  <i className="block h-full rounded-full bg-nets-blue" style={{ width: `${o.pct}%` }} />
                </span>
                <span className="hidden text-right text-ink-2 tabular-nums sm:inline">{o.amount}</span>
                <span className="text-right text-ink-2 tabular-nums">{o.pct}%</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Suggestions items={suggestions.filter((s) => s.tab === 'patterns')} title="Suggestions for your sales patterns" />
    </div>
  )
}
