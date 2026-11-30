// Feature: Insights | side-by-side bars for Day / Week / Month comparison (Recharts)
'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from '@/components/dashboard/use-reduced-motion'

export const THIS_COLOUR = '#0B4DB8'
export const BEFORE_COLOUR = '#CBD5E1'
const TICK = { fontSize: 12, fill: '#46536A' }

// Section: Dollar scale labels | $800, $1.5k, $12k
/** "$800", "$1.5k", "$12k" for the scale. @param {number} dollars */
export function shortDollars(dollars) {
  if (dollars >= 10000) return `$${Math.round(dollars / 1000)}k`
  if (dollars >= 1000) return `$${(Math.round(dollars / 100) / 10).toString()}k`
  return `$${Math.round(dollars)}`
}

// Section: Legend | colour swatch and name for each series
/** Legend: a colour swatch and its name for each series. @param {{items: {label: string, colour: string}[], testId?: string}} props */
export function Legend({ items, testId }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-ink-2" data-testid={testId}>
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-2.5 rounded-[2px]" style={{ background: i.colour }} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

// Section: Compare bars chart | this period (blue) next to before (grey)
/**
 * Two bars per label: "this" (blue) next to "before" (grey). Labels under each pair, a dollar scale up the side,
 * the exact figures on hover or tap, and the same figures as a list for screen readers. Periods still to come show
 * only the grey bar. Bars grow in unless less motion is asked for.
 * @param {{
 *   bars: {key: string, label: string, thisCents: number, beforeCents: number, future: boolean, tip: string}[],
 *   labels: {this: string, before: string}, ariaLabel: string, testId?: string, height?: number,
 * }} props
 */
export function CompareBars({ bars, labels, ariaLabel, testId, height = 220 }) {
  const reduced = useReducedMotion()
  const many = bars.length > 9
  const data = bars.map((b) => ({ ...b, thisDollars: b.future ? null : b.thisCents / 100, beforeDollars: b.beforeCents / 100 }))
  return (
    <div data-testid={testId}>
      {/* Section: This vs before legend */}
      <Legend testId="compare-legend" items={[{ label: labels.this, colour: THIS_COLOUR }, { label: labels.before, colour: BEFORE_COLOUR }]} />
      {/* Section: Side-by-side bars */}
      <div style={{ height }} className="mt-2 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height }}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={many ? '12%' : '22%'} barGap={2} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <YAxis tick={TICK} tickLine={false} axisLine={false} width={44} tickFormatter={shortDollars} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#CBD3DE' }} interval={many ? 'preserveStartEnd' : 0} minTickGap={4} tick={TICK} />
            <Tooltip
              cursor={{ fill: '#F5F7FA' }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <div className="rounded-lg border border-line bg-white px-3 py-2 text-[13px] font-medium text-ink shadow-panel">{payload[0].payload.tip}</div>
                ) : null
              }
            />
            <Bar dataKey="beforeDollars" name={labels.before} fill={BEFORE_COLOUR} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={!reduced} animationDuration={600} />
            <Bar dataKey="thisDollars" name={labels.this} fill={THIS_COLOUR} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={!reduced} animationDuration={600} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Section: Screen reader list */}
      <ul className="sr-only" aria-label={ariaLabel}>
        {bars.map((b) => (
          <li key={b.key}>{b.tip}</li>
        ))}
      </ul>
    </div>
  )
}
