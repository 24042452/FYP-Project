// Feature: Promotions | two tabs under a page heading (Promotions and Offers)
import Link from 'next/link'

/**
 * Two tabs under a page heading (links, so each tab has its own URL and works without JavaScript).
 * @param {{label: string, tabs: {href: string, label: string, current: boolean}[]}} props
 */
export function PageTabs({ label, tabs }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2 border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.current ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center border-b-2 px-3 text-[14px] font-semibold no-underline transition-colors motion-reduce:transition-none ${t.current ? 'border-nets-blue text-nets-blue' : 'border-transparent text-ink-2 hover:text-nets-blue'}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
