// Feature: Insights | sales by week, one line per outlet (Recharts)
'use client'

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from '@/components/dashboard/use-reduced-motion'
import { formatSGD } from '@/lib/money'
import { shortDay } from '@/lib/recon/reconcile'
import { Legend, shortDollars } from './CompareBars'
import { SERIES } from './PayMix'

const TICK = { fontSize: 12, fill: '#46536A' }

/**
 * Sales by week, one line per outlet, with the outlet names in a legend, a dollar scale, week labels ("16 Nov"),
 * every outlet's figure for a week on hover or tap, and the same figures as a list for screen readers.
 * @param {{lines: {weeks: string[], series: {id: string, name: string, points: number[]}[]}}} props
 */
export function OutletLines({ lines }) {
  const reduced = useReducedMotion()
  const data = lines.weeks.map((w, i) => ({
    week: shortDay(w),
    ...Object.fromEntries(lines.series.map((s) => [s.id, s.points[i] / 100])),
  }))
  return (
    <div data-testid="chart-outlet-lines">
      {/* Section: Outlet names legend */}
      <Legend testId="outlet-legend" items={lines.series.map((s, i) => ({ label: s.name, colour: SERIES[i % SERIES.length] }))} />
      {/* Section: Sales by week lines chart */}
      <div className="mt-2 h-[240px] w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 240 }}>
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <YAxis tick={TICK} tickLine={false} axisLine={false} width={44} tickFormatter={shortDollars} />
            <XAxis dataKey="week" tick={TICK} tickLine={false} axisLine={{ stroke: '#CBD3DE' }} interval="preserveStartEnd" minTickGap={12} />
            {/* Section: Week of ... hover figures */}
            <Tooltip
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-line bg-white px-3 py-2 text-[13px] text-ink shadow-panel">
                    <p className="m-0 font-semibold">Week of {label}</p>
                    {payload.map((p) => (
                      <p key={String(p.dataKey)} className="m-0">
                        {p.name}: {formatSGD(Math.round(Number(p.value) * 100))}
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {lines.series.map((s, i) => (
              <Line key={s.id} type="monotone" dataKey={s.id} name={s.name} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={{ r: 2.5 }} isAnimationActive={!reduced} animationDuration={700} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {/* Section: Screen reader list */}
      <ul className="sr-only" aria-label="Sales by week for each outlet">
        {lines.series.map((s) => (
          <li key={s.id}>
            {s.name}: {s.points.map((p, i) => `week of ${shortDay(lines.weeks[i])} ${formatSGD(p)}`).join(', ')}
          </li>
        ))}
      </ul>
    </div>
  )
}
