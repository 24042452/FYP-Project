'use client'

import { useRef, useState } from 'react'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** Lightest to darkest blue: no sales, then four levels. */
export const LEVELS = ['#F1F4F8', '#DCE6F7', '#A8C3F0', '#4F7FD6', '#0B4DB8']
/** '9a', '12p' */
const tick = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`

/**
 * When the business is busy: weekdays down the side, open hours along the top, darker = more sales on average.
 * Hover, focus or tap a square to read its figure underneath. For the keyboard the grid is one stop: arrow keys
 * move between squares (Home / End jump along the row). On phones the grid scrolls sideways inside its panel;
 * the page itself never does.
 * @param {{hours: number[], cells: {dow: number, hour: number, level: number, tip: string}[]}} props
 */
export function HeatGrid({ hours, cells }) {
  const [picked, setPicked] = useState(/** @type {string | null} */ (null))
  const [at, setAt] = useState({ row: 0, col: 0 })
  const refs = useRef(/** @type {Record<string, HTMLButtonElement | null>} */ ({}))
  const byCell = new Map(cells.map((c) => [`${c.dow}|${c.hour}`, c]))
  const tipAt = (row, col) => byCell.get(`${row}|${hours[col]}`)?.tip ?? null

  /** @param {number} row @param {number} col */
  function move(row, col) {
    const r = Math.max(0, Math.min(DAYS.length - 1, row))
    const c = Math.max(0, Math.min(hours.length - 1, col))
    setAt({ row: r, col: c })
    setPicked(tipAt(r, c))
    refs.current[`${r}|${c}`]?.focus()
  }

  /** @param {React.KeyboardEvent} e @param {number} row @param {number} col */
  function onKey(e, row, col) {
    const keys = {
      ArrowRight: [row, col + 1], ArrowLeft: [row, col - 1], ArrowDown: [row + 1, col], ArrowUp: [row - 1, col],
      Home: [row, 0], End: [row, hours.length - 1],
    }
    const to = keys[/** @type {keyof typeof keys} */ (e.key)]
    if (!to) return
    e.preventDefault()
    move(to[0], to[1])
  }

  return (
    <div data-testid="heat-grid">
      <div className="overflow-x-auto pb-1">
        <table className="w-full border-separate border-spacing-[3px] text-[12px] text-ink-2">
          <caption className="sr-only">Average sales by weekday and hour. Use the arrow keys to move between hours and days.</caption>
          <thead>
            <tr>
              <th scope="col" className="w-9" />
              {hours.map((h) => (
                <th key={h} scope="col" className="min-w-7 text-center font-normal">
                  {tick(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((d, dow) => (
              <tr key={d}>
                <th scope="row" className="pr-1 text-left font-normal">
                  {d}
                </th>
                {hours.map((h, col) => {
                  const c = byCell.get(`${dow}|${h}`)
                  const current = at.row === dow && at.col === col
                  return (
                    <td key={h} className="p-0">
                      <button
                        type="button"
                        ref={(el) => {
                          refs.current[`${dow}|${col}`] = el
                        }}
                        tabIndex={current ? 0 : -1}
                        aria-label={c?.tip}
                        onMouseEnter={() => setPicked(c?.tip ?? null)}
                        onFocus={() => {
                          setAt({ row: dow, col })
                          setPicked(c?.tip ?? null)
                        }}
                        onClick={() => setPicked(c?.tip ?? null)}
                        onKeyDown={(e) => onKey(e, dow, col)}
                        className="block h-7 w-full min-w-7 cursor-pointer rounded-[4px] transition-transform focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nets-blue motion-safe:hover:scale-110"
                        style={{ background: LEVELS[c?.level ?? 0] }}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 min-h-5 text-[13px] font-medium text-ink" aria-live="polite">
          {picked ?? 'Tap or point at a square to see its figure.'}
        </p>
        <div className="flex items-center gap-1.5 text-[12px] text-ink-3" aria-hidden="true">
          Fewer sales
          {LEVELS.map((c) => (
            <i key={c} className="inline-block size-3 rounded-[3px]" style={{ background: c }} />
          ))}
          More sales
        </div>
      </div>
    </div>
  )
}
