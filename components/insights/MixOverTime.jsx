// Feature: Insights | weekly sales bars split by payment type (Recharts)
'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from '@/components/dashboard/use-reduced-motion'
import { formatSGD } from '@/lib/money'
import { shortDay } from '@/lib/recon/reconcile'
import { Legend, shortDollars } from './CompareBars'
import { colourFor } from './PayMix'

const TICK = { fontSize: 12, fill: '#46536A' }

/**
 * Each week's sales as one bar, split by payment type (same colour per type as everywhere else), with a legend,
 * a dollar scale, week labels, the week's split on hover or tap, and the figures as a list for screen readers.
 * @param {{overTime: {weeks: string[], series: {channel: string, label: string, cents: number[]}[]}}} props
 */
export function MixOverTime({ overTime }) {
  const reduced = useReducedMotion()
  const data = overTime.weeks.map((w, i) => ({ week: shortDay(w), ...Object.fromEntries(overTime.series.map((s) => [s.channel, s.cents[i] / 100])) }))
  return (
    <div data-testid="chart-mix-weeks">
      {/* Section: Payment type legend */}
      <Legend testId="mix-legend" items={overTime.series.map((s) => ({ label: s.label, colour: colourFor(s.channel) }))} />
      {/* Section: Weekly bars split by payment type */}
      <div className="mt-2 h-[240px] w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 240 }}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <YAxis tick={TICK} tickLine={false} axisLine={false} width={44} tickFormatter={shortDollars} />
            <XAxis dataKey="week" tick={TICK} tickLine={false} axisLine={{ stroke: '#CBD3DE' }} interval="preserveStartEnd" minTickGap={12} />
            {/* Section: Week of ... hover figures */}
            <Tooltip
              cursor={{ fill: '#F5F7FA' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-line bg-white px-3 py-2 text-[13px] text-ink shadow-panel">
                    <p className="m-0 font-semibold">Week of {label}</p>
                    {[...payload].reverse().map((p) => (
                      <p key={String(p.dataKey)} className="m-0">
                        {p.name}: {formatSGD(Math.round(Number(p.value) * 100))}
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {overTime.series.map((s, i) => (
              <Bar
                key={s.channel}
                dataKey={s.channel}
                name={s.label}
                stackId="mix"
                fill={colourFor(s.channel)}
                radius={i === overTime.series.length - 1 ? [3, 3, 0, 0] : 0}
                isAnimationActive={!reduced}
                animationDuration={600}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Section: Screen reader list */}
      <ul className="sr-only" aria-label="Sales by payment type, each week">
        {overTime.weeks.map((w, i) => (
          <li key={w}>
            Week of {shortDay(w)}: {overTime.series.map((s) => `${s.label} ${formatSGD(s.cents[i])}`).join(', ')}
          </li>
        ))}
      </ul>
    </div>
  )
}
