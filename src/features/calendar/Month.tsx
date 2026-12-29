import { useEffect, useRef, type KeyboardEvent } from 'react'
import { addDays, toDateStr } from '../../lib/dates'
import type { Occurrence } from '../../lib/occurrences'
import type { DateStr } from '../../data/types'
import { Button } from '../../ui'
import { DayList, describe, longDay, startNew, useWide, type Open } from './items'

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

type Props = { days: DateStr[]; day: DateStr; entries: Occurrence[]; onDay: (d: DateStr) => void; onOpen: Open }

export default function Month({ days, day, entries, onDay, onOpen }: Props) {
  const wide = useWide()
  const grid = useRef<HTMLDivElement>(null)
  const follow = useRef(false)
  const now = new Date()
  const today = toDateStr(now)
  const on = (date: DateStr) => entries.filter(o => o.date === date)

  useEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
    follow.current = false
  }, [day])

  function keys(e: KeyboardEvent) {
    const step = STEPS[e.key]
    if (!step || !(e.target as Element).classList.contains('cal-date')) return
    e.preventDefault()
    follow.current = true
    onDay(addDays(day, step))
  }

  function press(date: DateStr) {
    // On a laptop an empty day has nothing to show, so it starts something there.
    if (wide && !on(date).length) startNew({ date })
    onDay(date)
  }

  return (
    <>
      <div className="cal-month" ref={grid} onKeyDown={keys}>
        {days.slice(0, 7).map(date => <span key={date} className="cal-weekday" aria-hidden="true">{longDay(date).slice(0, 3)}</span>)}
        {days.map(date => {
          const list = on(date)
          return (
            <div key={date} role="group" aria-label={longDay(date)}
              className={`cal-cell ${date.slice(0, 7) !== day.slice(0, 7) ? 'is-outside' : ''} ${date === day ? 'is-chosen' : ''}`}>
              <button type="button" className="cal-date" tabIndex={date === day ? 0 : -1}
                aria-current={date === today ? 'date' : undefined} aria-pressed={date === day}
                aria-label={`Choose ${longDay(date)}, ${list.length} ${list.length === 1 ? 'item' : 'items'}${list.some(o => o.item.kind === 'exam') ? ', exam' : ''}`}
                onClick={() => press(date)}>
                <b>{Number(date.slice(8))}</b>
                {!wide && <span className="cal-marks">
                  {list.slice(0, 3).map(o => <i key={o.item.id} className={describe(o, now).className} />)}
                </span>}
              </button>
              {wide && list.slice(0, 3).map(o => {
                const d = describe(o, now)
                return (
                  <button type="button" key={o.item.id} className={`cal-item ${d.className}`} aria-label={d.label} onClick={() => onOpen(o)}>
                    <span className="cal-title">{d.exam && 'Exam: '}{o.item.title}</span>
                    {d.word && <span className="cal-meta">{d.word}</span>}
                  </button>
                )
              })}
              {wide && list.length > 3 && (
                <button type="button" className="cal-more" aria-label={`+${list.length - 3} more on ${longDay(date)}`} onClick={() => onDay(date)}>
                  +{list.length - 3}
                </button>
              )}
            </div>
          )
        })}
      </div>
      <section className="cal-chosen" aria-labelledby="cal-chosen">
        <div className="cal-day-head">
          <h2 id="cal-chosen">{longDay(day)}</h2>
          <Button onClick={() => startNew({ date: day })} aria-label={`Add on ${longDay(day)}`}>Add</Button>
        </div>
        {on(day).length ? <DayList entries={on(day)} onOpen={onOpen} /> : <p className="cal-empty">Nothing on this day.</p>}
      </section>
    </>
  )
}
