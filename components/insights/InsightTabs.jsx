// Feature: Insights | the four tabs: Overview, Sales patterns, Payments, Outlets
import Link from 'next/link'
import { insightsHref } from '@/lib/insights/links'

const LABELS = { overview: 'Overview', patterns: 'Sales patterns', payments: 'Payments', outlets: 'Outlets' }

/**
 * The Insights tabs (links, so each has its own address and works without JavaScript), with the download
 * buttons on the right (`actions`). Outlets is shown only for a business with several outlets and none picked.
 * @param {{current: string, showOutlets: boolean, period: string, range: string, actions?: React.ReactNode}} props
 */
export function InsightTabs({ current, showOutlets, period, range, actions = null }) {
  const tabs = /** @type {(keyof typeof LABELS)[]} */ (['overview', 'patterns', 'payments', ...(showOutlets ? ['outlets'] : [])])
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-line">
      <nav aria-label="Insights sections" className="-mb-px flex max-w-full gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <Link
            key={t}
            href={insightsHref({ tab: t, period, range })}
            aria-current={t === current ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center border-b-2 px-3 text-[14px] font-semibold whitespace-nowrap no-underline transition-colors motion-reduce:transition-none ${
              t === current ? 'border-nets-blue text-nets-blue' : 'border-transparent text-ink-2 hover:text-nets-blue'
            }`}
          >
            {LABELS[t]}
          </Link>
        ))}
      </nav>
      {actions ? <div className="mb-2 ml-auto flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  )
}
