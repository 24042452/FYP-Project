// Feature: Insights | the coloured day-by-hour grid used by the heat map
'use client'

import { useRef, useState } from 'react'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// Section: Square colours | white for no sales, four blues, grey stripes for Not yet
/** No sales (white, outlined), then four blues from light to dark (see the legend in WeekHeat). */
export const LEVELS = ['#FFFFFF', '#DCE6F7', '#A8C3F0', '#4F7FD6', '#0B4DB8']
/** Squares that have not happened yet: light grey with thin diagonal lines. */
export const NOT_YET = 'repeating-linear-gradient(135deg, #FFFFFF 0 3px, #E2E7EE 3px 5px)'
/** '9a', '12p' */
const tick = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`

/**
 * One week of sales by hour: weekdays down the side, hours along the top. Hover, focus or tap a square to read its
 * figure underneath. For the keyboard the grid is one stop: arrow keys move between squares (Home / End along the
 * row). On phones it scrolls sideways inside its panel; the page itself never does.
 * @param {{hours: number[], cells: {dow: number, hour: number, level: number, notYet: boolean, tip: string}[], caption: string}} props
 */
export function HeatGrid({ hours, cells, caption }) {
  const [picked, setPicked] = useState(/** @type {string | null} */ (null))
  const [at, setAt] = useState({ row: 0, col: 0 })
  const refs = useRef(/** @type {Record<string, HTMLButtonElement | null>} */ ({}))
  const byCell = new Map(cells.map((c) => [`${c.dow}|${c.hour}`, c]))
  const tipAt = (row, col) => byCell.get(`${row}|${hours[col]}`)?.tip ?? null

  // Section: Keyboard moves | arrow keys, Home and End move between squares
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
          <caption className="sr-only">{caption}. Use the arrow keys to move between hours and days.</caption>
          {/* Section: Hours along the top */}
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
          {/* Section: Weekday rows and squares */}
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
                        className="block h-7 w-full min-w-7 cursor-pointer rounded-[4px] ring-1 ring-line ring-inset transition-transform focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nets-blue motion-safe:hover:scale-110"
                        style={{ background: c?.notYet ? NOT_YET : LEVELS[c?.level ?? 0] }}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Section: Figure under the grid */}
      <p className="m-0 mt-2 min-h-5 text-[13px] font-medium text-ink" aria-live="polite">
        {picked ?? 'Tap or point at a square to see its figure.'}
      </p>
    </div>
  )
}
