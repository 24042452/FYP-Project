// Feature: Insights | Last 4 weeks / 3 months / 6 months switch
import Link from 'next/link'
import { RANGES } from '@/lib/insights/model'
import { insightsHref } from '@/lib/insights/links'

/**
 * Last 4 weeks / 3 months / 6 months for the Sales patterns, Payments and Outlets tabs (whole weeks ending
 * yesterday). Keeps the tab, and on Sales patterns the week shown in "Sales by hour" and whether it is compared.
 * @param {{tab: string, period: string, range: string, week?: string | null, compare?: boolean}} props
 */
export function RangeNav({ tab, period, range, week = null, compare = false }) {
  return (
    <nav aria-label="Time range" className="inline-flex rounded-lg border border-line-strong bg-white p-0.5 shadow-panel">
      {Object.entries(RANGES).map(([key, r]) => (
        <Link
          key={key}
          href={insightsHref({ tab, period, range: key, week, compare })}
          aria-current={key === range ? 'true' : undefined}
          className={`inline-flex min-h-11 items-center rounded-md px-3 text-[15px] font-semibold no-underline sm:px-4 ${
            key === range ? 'bg-nets-blue-soft text-info' : 'text-ink-2 hover:bg-page'
          }`}
        >
          <span className="sm:hidden">{r.label.replace('Last ', '')}</span>
          <span className="hidden sm:inline">{r.label}</span>
        </Link>
      ))}
    </nav>
  )
}
