'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { HeatGrid, LEVELS, NOT_YET } from './HeatGrid'

/**
 * @typedef {{monday: string | null, label: string, title: string, cells: any[]}} Grid
 * @typedef {{hours: number[], grids: Grid[], legend: {level: number, label: string}[], compare: {text: string} | null}} WeekHeatModel
 * @typedef {{thisHref: string, lastHref: string, compareHref: string, compare: boolean, current: string,
 *   options: {monday: string, label: string, href: string}[]}} WeekNav
 */

/** True on screens 1024px and wider (two grids side by side). */
function useWide() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(min-width: 1024px)')
    const update = () => setWide(q.matches)
    update()
    q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  return wide
}

const pill = (on) =>
  `inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 text-[14px] font-semibold no-underline ${on ? 'bg-nets-blue-soft text-info' : 'text-ink-2 hover:bg-page'}`

/**
 * "Sales by hour" for a real week: a week picker (This week, Last week, or any of the last 26 weeks), a "compare with
 * the week before" toggle, a legend that says what each shade means in dollars, and the grid(s): side by side on
 * wide screens, one at a time with a switch on phones. Without `nav` (the monthly report) only the grid and legend.
 * @param {{heat: WeekHeatModel, nav?: WeekNav | null}} props
 */
export function WeekHeat({ heat, nav = null }) {
  const router = useRouter()
  const wide = useWide()
  const [shown, setShown] = useState(0)
  const two = heat.grids.length === 2
  const grids = two && !wide ? [heat.grids[shown]] : heat.grids

  return (
    <section aria-labelledby="week-heat-h" className="min-w-0 rounded-[12px] border border-line bg-white px-4 pt-4 pb-4 shadow-panel sm:px-5 sm:pt-[18px] sm:pb-5" data-testid="week-heat">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 id="week-heat-h" className="text-[17px] font-semibold">
            Sales by hour
            <span className="ml-2 text-[13px] font-normal text-ink-3">Real sales in each hour of the week</span>
          </h2>
        </div>
        {nav ? (
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Week" className="inline-flex rounded-lg border border-line-strong bg-white p-0.5">
              <Link href={nav.thisHref} aria-current={nav.current === nav.options[0].monday ? 'true' : undefined} className={pill(nav.current === nav.options[0].monday)}>
                This week
              </Link>
              <Link href={nav.lastHref} aria-current={nav.current === nav.options[1].monday ? 'true' : undefined} className={pill(nav.current === nav.options[1].monday)}>
                Last week
              </Link>
            </nav>
            <label className="sr-only" htmlFor="week-pick">
              Pick a week
            </label>
            <select
              id="week-pick"
              value={nav.options.find((o) => o.monday === nav.current)?.href ?? ''}
              onChange={(e) => router.push(e.target.value)}
              className="min-h-10 rounded-lg border border-line-strong bg-white px-2 text-[14px] text-ink-2"
            >
              {nav.options.map((o) => (
                <option key={o.monday} value={o.href}>
                  {o.label}
                </option>
              ))}
            </select>
            <Link href={nav.compareHref} aria-pressed={nav.compare} className={`${pill(nav.compare)} border border-line-strong`}>
              {nav.compare ? <Check className="size-4" aria-hidden="true" /> : null}
              Compare with the week before
            </Link>
          </div>
        ) : null}
      </div>

      <p className="m-0 mt-2 text-[13px] text-ink-3">
        How to read this: each square is one hour on one day. The darker the blue, the more you sold in that hour. Squares with thin grey lines have not happened yet.
      </p>

      {heat.compare ? (
        <p className="m-0 mt-3 text-[15px] text-ink-2" data-testid="heat-compare">
          {heat.compare.text}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-2" data-testid="heat-legend">
        <span className="font-semibold text-ink">Sales in an hour:</span>
        {heat.legend.map((l) => (
          <span key={l.level} className="inline-flex items-center gap-1.5">
            <i aria-hidden="true" className="inline-block size-3.5 rounded-[3px] border border-line" style={{ background: LEVELS[l.level] }} />
            {l.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="inline-block size-3.5 rounded-[3px] border border-line" style={{ background: NOT_YET }} />
          Not yet
        </span>
      </div>

      {two && !wide ? (
        <div role="group" aria-label="Which week" className="mt-3 inline-flex rounded-lg border border-line-strong bg-white p-0.5">
          {heat.grids.map((g, i) => (
            <button key={g.label} type="button" aria-pressed={shown === i} onClick={() => setShown(i)} className={pill(shown === i)}>
              {g.label.replace(' (so far)', '')}
            </button>
          ))}
        </div>
      ) : null}

      <div className={`mt-3 grid gap-5 ${grids.length === 2 ? 'lg:grid-cols-2' : ''}`}>
        {grids.map((g) => (
          <div key={g.title} className="min-w-0">
            <h3 className="m-0 mb-1 text-[14px] font-semibold">{g.title}</h3>
            <HeatGrid hours={heat.hours} cells={g.cells} caption={`Sales by hour, ${g.title}`} />
          </div>
        ))}
      </div>
    </section>
  )
}
