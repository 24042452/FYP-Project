// Feature: Insights | payment mix bars and the shared chart colours
import { formatSGD } from '@/lib/money'

/** Blues for several series (outlets), in order. */
export const SERIES = ['#0B4DB8', '#4F7FD6', '#93B4EA', '#CBD9F4', '#082F70']

/** One fixed colour per payment type, so a type looks the same in every chart. */
const BY_CHANNEL = { nets_qr: '#0B4DB8', card: '#4F7FD6', nets_click: '#93B4EA', enets: '#082F70', sgqr: '#CBD9F4' }
/** @param {string} channel */
export const colourFor = (channel) => BY_CHANNEL[/** @type {keyof typeof BY_CHANNEL} */ (channel)] ?? '#A8C3F0'

/**
 * How customers paid: one bar split by payment type, then a legend with each type's share and dollars.
 * @param {{mix: {channel: string, label: string, pct: number, cents: number}[], testId?: string}} props
 */
export function PayMix({ mix, testId }) {
  if (mix.length === 0) return <p className="m-0 text-[14px] text-ink-3">No payments yet.</p>
  return (
    <div data-testid={testId}>
      <div className="flex h-3 overflow-hidden rounded-full bg-mute-bg" aria-hidden="true">
        {mix.map((m) => (
          <i key={m.channel} className="insight-grow block h-full origin-left" style={{ width: `${m.pct}%`, background: colourFor(m.channel) }} />
        ))}
      </div>
      <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0 text-[14px]">
        {mix.map((m) => (
          <li key={m.channel} className="flex items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-2 text-ink-2">
              <i aria-hidden="true" className="inline-block size-2.5 flex-none rounded-[2px]" style={{ background: colourFor(m.channel) }} />
              {m.label}
            </span>
            <span className="text-ink tabular-nums">
              <b className="font-semibold">{m.pct}%</b> <span className="text-ink-3">· {formatSGD(m.cents)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
