// Feature: Insights | builds the links between tabs and settings
// Links between Insights tabs and settings. Defaults are left out of the address (Overview, today, 3 months, this
// week). Overview keeps its Day/Week/Month; the other tabs keep their range; Sales patterns also keeps the week
// shown in "Sales by hour" and whether it is compared with the week before.

/**
 * @param {{tab: string, period: string, range: string, week?: string | null, compare?: boolean}} p
 * @returns {string}
 */
export function insightsHref({ tab, period, range, week = null, compare = false }) {
  const q = new URLSearchParams()
  if (tab !== 'overview') q.set('tab', tab)
  if (tab === 'overview' && period !== 'day') q.set('period', period)
  if (tab !== 'overview' && range !== '3m') q.set('range', range)
  if (tab === 'patterns' && week) q.set('week', week)
  if (tab === 'patterns' && compare) q.set('compare', '1')
  const s = q.toString()
  return s ? `/insights?${s}` : '/insights'
}
