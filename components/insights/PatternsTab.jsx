// Feature: Insights | Sales patterns tab: best days, busy hours, month estimate
import { InsightBars } from './InsightBars'
import { Panel } from '@/components/dashboard/Panel'
import { Suggestions } from './Suggestions'
import { WeekHeat } from './WeekHeat'

const FINDING_COLS = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3' }

/** @param {{say: string}} props */
const Say = ({ say }) => (say ? <p className="m-0 mb-1 text-[15px] text-ink-2">{say}</p> : null)

/**
 * Sales patterns: what we noticed, then when the business is busy and how it trends.
 * @param {{model: any, suggestions: any[], weekNav?: import('./WeekHeat').WeekNav | null}} props `model` from loadInsights (patterns)
 */
export function PatternsTab({ model: m, suggestions, weekNav = null }) {
  // Section: Month estimate bar | adds the dashed Est. bar to Sales by month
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
      {/* Section: What we noticed */}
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

      {/* Section: Sales by hour (week heat map) */}
      <WeekHeat key={`${weekNav?.current ?? ""}|${weekNav?.compare ? 1 : 0}`} heat={m.weekHeat} nav={weekNav} />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Section: Sales by month */}
        <Panel title="Sales by month" tech="Revenue trend, last 12 months">
          <Say say={m.trend.say} />
          <InsightBars bars={trendBars} ariaLabel="Sales by month" testId="chart-months" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">
            {m.trend.note}
            {m.estimate ? ` Dashed bar: estimate for ${monthNow} (not a promise).` : ''}
          </p>
        </Panel>
        {/* Section: Average spend */}
        <Panel title="Average spend" tech="Per sale, by weekday">
          <Say say={m.avgSpend.say} />
          <InsightBars bars={m.avgSpend.bars} ariaLabel="Average spend per sale by weekday" testId="chart-avg-spend" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: what one customer spends on average, on each day of the week.</p>
        </Panel>
        {/* Section: Best days */}
        <Panel title="Best days" tech="Average sales per weekday">
          <Say say={m.days.say} />
          <InsightBars bars={m.days.bars} ariaLabel="Average sales per weekday" testId="chart-days" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: what you sell on an average Monday, Tuesday and so on. Darker bars: your best days.</p>
        </Panel>
        {/* Section: Busiest hours */}
        <Panel title="Busiest hours" tech="Sales by hour">
          <Say say={m.hours.say} />
          <InsightBars bars={m.hours.bars} ariaLabel="Share of sales by hour" testId="chart-hours" />
          <p className="m-0 mt-2 text-[13px] text-ink-3">How to read this: all sales in each hour of the day, added up over the period. Darker bars: your busiest times.</p>
        </Panel>
      </div>

      {/* Section: Suggestions */}
      <Suggestions items={suggestions.filter((s) => s.tab === 'patterns')} title="Suggestions for your sales patterns" />
    </div>
  )
}
