// Feature: Insights | the Insights page with its four tabs and downloads
import { redirect } from 'next/navigation'
import { getCurrentMerchant } from '@/lib/data/merchant'
import { getSelectedOutlet } from '@/lib/outlets/server'
import { parseRange } from '@/lib/insights/model'
import { parsePeriod } from '@/lib/insights/periods'
import { loadInsights, parseTab } from '@/lib/insights/load'
import { tabHasData } from '@/lib/insights/empty'
import { weekOptions } from '@/lib/insights/week-heat'
import { insightsHref } from '@/lib/insights/links'
import { sgtDate } from '@/lib/dates'
import { InsightTabs } from '@/components/insights/InsightTabs'
import { OverviewTab } from '@/components/insights/OverviewTab'
import { PatternsTab } from '@/components/insights/PatternsTab'
import { OutletsTab } from '@/components/insights/OutletsTab'
import { PaymentsTab } from '@/components/insights/PaymentsTab'
import { RangeNav } from '@/components/insights/RangeNav'
import { DownloadMenu } from '@/components/insights/DownloadMenu'
import { SwitchFx } from '@/components/dashboard/SwitchFx'
import { Panel, EmptyState } from '@/components/dashboard/Panel'

export const metadata = { title: 'Insights · Merchant Portal' }

/** @param {unknown} v */
const first = (v) => (Array.isArray(v) ? v[0] : v)

export default async function InsightsPage({ searchParams }) {
  // The merchant comes only from the session, never from the address.
  const merchant = await getCurrentMerchant()
  if (merchant.tier === 'hq' && !merchant.chosen) redirect('/group')
  const sp = await searchParams
  const range = parseRange(first(sp?.range))
  const period = parsePeriod(first(sp?.period))
  const { selected } = await getSelectedOutlet(merchant)
  const outletId = selected?.id ?? null

  // Section: Load the Insights data | for the chosen tab, period, range, outlet and week
  // Outlets needs several outlets and none picked; otherwise the loader gives Overview (`data.tab`).
  const nowIso = new Date().toISOString()
  const compare = first(sp?.compare) === '1'
  const data = await loadInsights({ merchant, outletId, tab: parseTab(first(sp?.tab)), period, range, nowIso, fallback: true, week: first(sp?.week) ?? null, compare })
  const tab = data.tab
  // Downloads follow the screen, including the week shown in "Sales by hour".
  const weekQuery = data.week ? `&week=${data.week}${data.compare ? '&compare=1' : ''}` : ''
  // Section: Sales by hour week picker | This week, Last week, older weeks and Compare with the week before
  // "Sales by hour" week picker: links keep the range; "This week" is the default (left out of the address).
  const options = weekOptions(sgtDate(nowIso))
  const weekHref = (/** @type {string | null} */ week, /** @type {boolean} */ cmp) =>
    insightsHref({ tab: 'patterns', period, range, week: week === options[0].monday ? null : week, compare: cmp })
  const weekNav =
    tab === 'patterns' && data.week
      ? {
          current: data.week,
          compare: Boolean(data.compare),
          thisHref: weekHref(options[0].monday, Boolean(data.compare)),
          lastHref: weekHref(options[1].monday, Boolean(data.compare)),
          compareHref: weekHref(data.week, !data.compare),
          options: options.map((o) => ({ ...o, href: weekHref(o.monday, Boolean(data.compare)) })),
        }
      : null

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Section: Insights heading and date range */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-tight font-bold">Insights</h1>
          <p className="mt-1 text-[14px] text-ink-3">Analytics · {selected ? selected.name : 'the whole business'}</p>
        </div>
        {tab !== 'overview' ? <RangeNav tab={tab} period={period} range={range} week={data.week && data.week !== options[0].monday ? data.week : null} compare={Boolean(data.compare)} /> : null}
      </div>

      {/* Section: Insights tabs and downloads | Overview, Sales patterns, Payments, Outlets; Download and Full report */}
      <InsightTabs
        current={tab}
        showOutlets={data.showOutlets}
        period={period}
        range={range}
        actions={
          <>
            <DownloadMenu label="Download" query={`scope=tab&tab=${tab}&period=${period}&range=${range}${weekQuery}`} />
            <DownloadMenu label="Full report" primary query={`scope=full&period=${period}&range=${range}${weekQuery}`} />
          </>
        }
      />

      <SwitchFx fxKey={`${tab}|${period}|${range}|${outletId ?? 'all'}`} variant="panels" className="flex flex-col gap-5 sm:gap-6">
        {/* Section: Not enough sales yet */}
        {!tabHasData(tab, data) ? (
          <Panel title="Not enough sales yet">
            <EmptyState>Once you have a few weeks of sales, we&apos;ll show your best days, busiest hours and more here.</EmptyState>
          </Panel>
        ) : null}
        {/* Section: The chosen tab | Overview, Sales patterns, Outlets or Payments */}
        {tab === 'overview' ? <OverviewTab model={data.overview} suggestions={data.suggestions} period={period} range={range} /> : null}
        {tab === 'patterns' && tabHasData(tab, data) ? <PatternsTab model={data.patterns} suggestions={data.suggestions} weekNav={weekNav} /> : null}
        {tab === 'outlets' && tabHasData(tab, data) ? <OutletsTab model={data.outlets} suggestions={data.suggestions} /> : null}
        {tab === 'payments' && tabHasData(tab, data) ? <PaymentsTab model={data.payments} suggestions={data.suggestions} /> : null}
      </SwitchFx>
    </div>
  )
}
