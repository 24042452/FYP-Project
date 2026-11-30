// Feature: Insights | decides when a tab has nothing to show
// Whether an Insights tab has anything to show; otherwise the page shows "Not enough sales yet". Pure.

/**
 * @param {string} tab
 * @param {Record<string, any>} loaded from loadInsights
 * @returns {boolean}
 */
export function tabHasData(tab, loaded) {
  if (tab === 'patterns') return Boolean(loaded.patterns?.hasData)
  if (tab === 'payments') return (loaded.payments?.mix?.length ?? 0) > 0
  if (tab === 'outlets') return (loaded.outlets?.rows ?? []).some((o) => o.grossCents > 0)
  return true // Overview: zeros are a real answer for today
}
