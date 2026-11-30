// Feature: Insights | suggestions: what we noticed and what to do
import Link from 'next/link'
import { ArrowRight, Lightbulb } from 'lucide-react'
import { Panel } from '@/components/dashboard/Panel'

/**
 * Suggestions from the Insights rules: what we noticed and what to do, with a link where the portal can help.
 * @param {{items: {id: string, title: string, text: string, href?: string}[], title?: string, empty?: string}} props
 */
export function Suggestions({ items, title = 'Suggestions', empty = 'Nothing needs your attention right now.' }) {
  return (
    <Panel title={title} tech="Worked out from your sales">
      {items.length === 0 ? (
        <p className="m-0 text-[14px] text-ink-2">{empty}</p>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3" data-testid="suggestions">
          {items.map((s, i) => (
            <li
              key={`${s.id}-${i}`}
              style={{ animationDelay: `${i * 90}ms` }}
              className="insight-in flex flex-col gap-1 rounded-[10px] border border-line border-l-4 border-l-warn bg-white px-4 py-3"
            >
              <p className="m-0 flex items-start gap-2 text-[15px] font-semibold">
                <Lightbulb className="mt-0.5 size-4 flex-none text-warn" aria-hidden="true" />
                <span>
                  <span className="sr-only">Suggestion: </span>
                  {s.title}
                </span>
              </p>
              <p className="m-0 text-[14px] text-ink-2">{s.text}</p>
              {s.href ? (
                <Link href={s.href} className="mt-auto inline-flex min-h-11 items-center gap-1 pt-1 text-[14px] font-semibold text-info no-underline hover:underline">
                  Take a look <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
