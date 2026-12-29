import { useEffect, useRef, type CSSProperties } from 'react'
import { formatTime, minutesOf, toDateStr, weekday } from '../../lib/dates'
import type { Occurrence } from '../../lib/occurrences'
import type { DateStr } from '../../data/types'
import { Button } from '../../ui'
import { DayList, describe, longDay, startNew, useWide, type Open } from './items'

const HOUR = 56 // px; matches --cal-hour
const SHORTEST = 48 // minutes: keeps the smallest block 44px tall
const HOURS = Array.from({ length: 24 }, (_, h) => h)

/** Where each block goes across a day: overlapping ones share the width. */
export function lanes(blocks: { start: number; end: number }[]): { lane: number; of: number }[] {
  const placed = blocks.map(() => ({ lane: 0, of: 1 }))
  let cluster: number[] = []
  let ends: number[] = []
  const close = () => {
    for (const i of cluster) placed[i].of = ends.length
    cluster = []
    ends = []
  }
  for (const i of blocks.map((_, i) => i).sort((a, b) => blocks[a].start - blocks[b].start)) {
    const { start, end } = blocks[i]
    if (ends.every(e => e <= start)) close()
    const free = ends.findIndex(e => e <= start)
    const lane = free < 0 ? ends.length : free
    ends[lane] = end
    placed[i].lane = lane
    cluster.push(i)
  }
  close()
  return placed
}

// A multi-day or untimed entry has no place in the hours.
const inStrip = ({ item, time }: Occurrence) => time === null || (!item.repeat && !!item.endDate && item.endDate > item.date!)

const block = (o: Occurrence) => {
  const start = Math.min(o.time!, 1440 - SHORTEST)
  const end = o.endTime === null ? o.time! + 60 : o.endTime <= o.time! ? 1440 : o.endTime
  return { start, end: Math.min(1440, Math.max(end, start + SHORTEST)) }
}

type Props = { days: DateStr[]; entries: Occurrence[]; onOpen: Open }

export default function Week({ days, entries, onOpen }: Props) {
  const wide = useWide()
  const scroller = useRef<HTMLDivElement>(null)
  const now = new Date()
  const today = toDateStr(now)
  const starts = entries.filter(o => !inStrip(o)).map(o => o.time!)
  const first = starts.length ? Math.min(...starts) : 480

  // Only when the week changes: saving something must not move what the person is looking at.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = (first / 60) * HOUR
  }, [days[0], wide]) // eslint-disable-line react-hooks/exhaustive-deps

  const on = (date: DateStr) => entries.filter(o => o.date === date)
  const head = (date: DateStr) => (
    <button type="button" className="cal-head" aria-current={date === today ? 'date' : undefined}
      aria-label={`Add on ${longDay(date)}`} onClick={() => startNew({ date })}>
      <span>{longDay(date).slice(0, 3)}</span>
      <b>{Number(date.slice(8))}</b>
    </button>
  )
  const chip = (o: Occurrence, style?: CSSProperties) => {
    const d = describe(o, now)
    return (
      <button type="button" key={o.item.id} className={`cal-item ${d.className}`} style={style} aria-label={d.label} onClick={() => onOpen(o)}>
        <span className="cal-title">{o.item.title}</span>
        <span className="cal-meta">{[d.clock, d.exam && 'Exam', d.word, o.item.place].filter(Boolean).join(' ')}</span>
      </button>
    )
  }

  if (!wide) {
    return (
      <div className="cal-days">
        {days.map(date => (
          <div key={date} role="group" aria-label={longDay(date)} className="cal-day">
            <div className="cal-day-head">
              <h2 aria-current={date === today ? 'date' : undefined}>{date === today ? `Today, ${longDay(date)}` : longDay(date)}</h2>
              <Button onClick={() => startNew({ date })} aria-label={`Add on ${longDay(date)}`}>Add</Button>
            </div>
            <DayList entries={on(date)} onOpen={onOpen} />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="cal-week" ref={scroller}>
      <div className="cal-axis" aria-hidden="true">
        <div className="cal-corner" />
        <div className="cal-strip">All day</div>
        <div className="cal-hours">{HOURS.map(h => <span key={h}>{formatTime(h * 60)}</span>)}</div>
      </div>
      {days.map(date => {
        const timed = on(date).filter(o => !inStrip(o))
        const spans = timed.map(block)
        const placed = lanes(spans)
        return (
          <div key={date} role="group" aria-label={longDay(date)}
            className={`cal-col ${date === today ? 'is-today' : ''} ${weekday(date) % 6 === 0 ? 'is-weekend' : ''}`}>
            {head(date)}
            <div className="cal-strip">{on(date).filter(inStrip).map(o => chip(o))}</div>
            <div className="cal-hours">
              {/* Pointer shortcut only; the keyboard uses the day button above. */}
              {HOURS.map(h => (
                <button type="button" key={h} className="cal-slot" tabIndex={-1} aria-hidden="true"
                  data-testid={`slot-${date}-${h}`} onClick={() => startNew({ date, time: h * 60 })} />
              ))}
              {timed.map((o, i) => chip(o, {
                top: (spans[i].start / 60) * HOUR,
                height: ((spans[i].end - spans[i].start) / 60) * HOUR - 2,
                left: `${(placed[i].lane / placed[i].of) * 100}%`,
                width: `${100 / placed[i].of}%`,
              }))}
              {date === today && <div className="cal-now" style={{ top: (minutesOf(now) / 60) * HOUR }}>
                <span className="sr-only">Now {formatTime(minutesOf(now))}</span>
              </div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
