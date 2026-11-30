// Feature: Promotions | the Promotions page: ready-made promotions and the Your own tab
import { requirePage } from '@/lib/data/merchant'
import { getSelectedOutlet } from '@/lib/outlets/server'
import { listOutlets } from '@/lib/data/outlets'
import { getPromotionSales, listPromotionRuns } from '@/lib/data/promotions'
import { listCustomPromotions } from '@/lib/data/customPromotions'
import { sgtDate } from '@/lib/dates'
import { buildPromotionsPage, resultsPlan } from '@/lib/promotions/view'
import { canTakeUp } from '@/lib/promotions/rules'
import { canChangeCustom } from '@/lib/promotions/custom'
import { PromotionsBoard } from '@/components/promotions/PromotionsBoard'
import { ResultsTable } from '@/components/promotions/ResultsTable'
import { PageTabs } from '@/components/promotions/custom/PageTabs'
import { CreatePromotionForm, CustomList, CustomStats, UnderstandResults } from '@/components/promotions/custom/CustomPromotions'
import { Panel } from '@/components/dashboard/Panel'

export const metadata = { title: 'Promotions · Merchant Portal' }

// Section: Tabs | Ready-made by NETS and Your own
/** @param {{own: boolean}} props */
function Tabs({ own }) {
  return (
    <PageTabs
      label="Kinds of promotion"
      tabs={[
        { href: '/campaigns', label: 'Ready-made by NETS', current: !own },
        { href: '/campaigns?view=own', label: 'Your own', current: own },
      ]}
    />
  )
}

/**
 * The "Your own" tab: promotions the merchant builds themself (Samuel's builder). The list and checkout tester
 * on the left, the Create a promotion form on the right (stacked on phones).
 * @param {{merchant: Awaited<ReturnType<typeof requirePage>>}} props
 */
async function OwnPromotionsTab({ merchant }) {
  // Section: Load your own promotions | and the outlets this person may pick
  const [custom, outlets] = await Promise.all([
    listCustomPromotions(merchant.id, { outletId: merchant.outletId ?? null }),
    listOutlets(merchant.id),
  ])
  const canAct = canTakeUp(merchant)
  const rows = custom.map((p) => ({ ...p, canChange: canChangeCustom(merchant, p) }))
  const mine = (merchant.outletId ? outlets.filter((o) => o.id === merchant.outletId) : outlets).map((o) => ({ id: o.id, name: o.name }))
  const who = merchant.tier === 'hq' || merchant.role === 'hq_owner' ? 'The franchisee does that.' : 'The owner or outlet manager does that.'

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] leading-tight font-bold">Promotions</h1>
        <p className="mt-1 text-[14px] text-ink-3">Your own promotions · set the deal, share a code, you fund the discount</p>
      </div>
      <Tabs own />
      <div className="flex flex-col gap-5" data-testid="own-promotions">
        {/* Section: Your own promotions stats */}
        <CustomStats rows={rows} />
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(19rem,0.85fr)]">
          {/* Section: Your own promotions list and checkout tester */}
          <CustomList rows={rows} outlets={mine} canAct={canAct} />
          <div className="flex min-w-0 flex-col gap-5">
            {/* Section: Create a promotion */}
            <Panel title="Create a promotion" tech="No code needed">
              {canAct ? (
                <CreatePromotionForm outlets={mine} lockedOutletId={merchant.outletId ?? null} />
              ) : (
                <p role="note" data-testid="view-only-note" className="rounded-lg bg-mute-bg px-3 py-3 text-[14px] text-ink-2">
                  You can look but not create promotions. {who}
                </p>
              )}
            </Panel>
            {/* Section: Understand the results */}
            <UnderstandResults />
          </div>
        </div>
      </div>
    </div>
  )
}

export default async function PromotionsPage({ searchParams }) {
  // The merchant comes only from the session. Like Refunds & disputes, an owner's page follows the outlet picked
  // in the "Showing" menu; an outlet manager only ever gets runs at their own outlet.
  const merchant = await requirePage('/campaigns')
  const sp = await searchParams
  if (sp?.view === 'own') return <OwnPromotionsTab merchant={merchant} />

  const { selected } = await getSelectedOutlet(merchant)
  const outletId = selected?.id ?? merchant.outletId ?? null
  const today = sgtDate(new Date().toISOString())

  // Section: Load ready-made promotions | the runs so far and the outlets
  const [runs, outlets] = await Promise.all([
    listPromotionRuns(merchant.id, { outletId: merchant.outletId ?? null }),
    listOutlets(merchant.id),
  ])

  // Results: each finished run's promotion days, and the same weekdays in the 4 weeks before it started.
  const plan = resultsPlan(runs, today, outletId)
  const sales = Object.fromEntries(
    await Promise.all(
      plan.map(async (p) => {
        const [promoDays, baseDays] = await Promise.all([getPromotionSales(merchant.id, p.promo), getPromotionSales(merchant.id, p.base)])
        return [p.runId, { promoDays, baseDays }]
      }),
    ),
  )

  const m = buildPromotionsPage({ category: merchant.category, runs, outlets, sales, today, access: merchant, outletId })

  return (
    <div className="flex flex-col gap-6">
      {/* Section: Promotions heading and answer | one sentence on how promotions are doing */}
      <div>
        <h1 className="text-[28px] leading-tight font-bold">Promotions</h1>
        <p className="mt-1 text-[14px] text-ink-3">
          Marketing campaigns · deals NETS runs for your customers{selected ? ` · ${selected.name}` : ''}
        </p>
        <p
          data-testid="promotions-answer"
          className="mt-3 max-w-[46ch] text-[clamp(1.35rem,1.05rem+1.1vw,1.85rem)] leading-[1.3] font-semibold tracking-[-0.015em]"
        >
          {m.sentence.before}
          {m.sentence.figure ? <em className="text-info not-italic">{m.sentence.figure}</em> : null}
          {m.sentence.after}
        </p>
        {m.sentence.before.includes('Take one up') ? null : <p className="mt-2 max-w-[65ch] text-base text-ink-2">{m.sub}</p>}
        {m.note ? (
          <p
            role="note"
            data-testid="view-only-note"
            className="mt-3 w-fit max-w-full rounded-lg border border-line bg-nets-blue-soft px-4 py-3 text-[15px] text-ink-2"
          >
            {m.note}
          </p>
        ) : null}
      </div>

      <Tabs own={false} />

      {/* Section: Ready-made promotions board | running now and promotions to take up */}
      <PromotionsBoard running={m.running} cards={m.cards} chips={m.chips} picker={m.picker} />

      {/* Section: Promotion results table */}
      <ResultsTable rows={m.results} />
    </div>
  )
}
