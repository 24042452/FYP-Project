// Links between Insights tabs and settings. Defaults are left out of the address (Overview, today, 3 months).
// Overview keeps its Day/Week/Month; the other tabs keep their range.

/**
 * @param {{tab: string, period: string, range: string}} p
 * @returns {string}
 */
export function insightsHref({ tab, period, range }) {
  const q = new URLSearchParams()
  if (tab !== 'overview') q.set('tab', tab)
  if (tab === 'overview' && period !== 'day') q.set('period', period)
  if (tab !== 'overview' && range !== '3m') q.set('range', range)
  const s = q.toString()
  return s ? `/insights?${s}` : '/insights'
}
