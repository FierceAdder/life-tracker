import { useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { Item } from '../../data/types'
import { useVisibleItems } from '../../data/selectors'
import { attention, isUrgent } from '../../lib/attention'
import { addDays, daysBetween, formatDay, formatTime, minutesOf, toDateStr } from '../../lib/dates'
import { endMinute, nowNext, type Occurrence } from '../../lib/occurrences'
import { useUndoDone } from '../../modules/shared/ItemList'
import { Panel, Row, useToast } from '../../ui'
import { dayInText, hrefFor, when } from './cardParts'

export default function TopStrip({ now }: { now: Date }) {
  const { profile } = useStore().data
  const hour = now.getHours()
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  return (
    <>
      <header className="dash-head">
        <h1>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}</h1>
        {profile.name && <p>Good {part}, {profile.name}</p>}
      </header>
      <div className="dash-top">
        <NowNext now={now} />
        <Attention now={now} />
      </div>
    </>
  )
}

function NowNext({ now }: { now: Date }) {
  const { logs } = useStore().data
  const { now: current, next } = nowNext(useVisibleItems(), logs, now)
  return (
    <Panel>
      <section className="dash-now" aria-labelledby="dash-now">
        <h2 id="dash-now" className="dash-label">Now</h2>
        {current ? <Current o={current} now={now} /> : <p className="dash-idle">Nothing on right now</p>}
      </section>
      <section className="dash-next" aria-labelledby="dash-next">
        <h2 id="dash-next" className="dash-label">Next</h2>
        {next ? <Upcoming o={next} now={now} /> : <p className="dash-idle">Nothing timed in the next 7 days</p>}
      </section>
    </Panel>
  )
}

function Current({ o, now }: { o: Occurrence; now: Date }) {
  const today = toDateStr(now)
  const offset = daysBetween(today, o.date) * 1440
  const start = offset + o.time!
  // Without an end time there is no honest "until", only when it began.
  const end = o.item.endTime === null ? null : offset + endMinute(o.item, o.date)
  const minute = minutesOf(now)
  const left = end === null ? 0 : end - minute
  const endDay = end === null ? 0 : Math.floor(end / 1440)
  return (
    <>
      <Link className="dash-title" to={hrefFor(o.item)}>{o.item.title}</Link>
      <p className="dash-meta">
        {end === null ? <span>since {formatTime(o.time!)}</span>
          : <span>until {endDay > 0 ? `${dayInText(addDays(today, endDay), today)}, ` : ''}{formatTime(end % 1440)}</span>}
        {end !== null && left < 1440 && <span>{duration(left)} left</span>}
        {o.item.place && <span>{o.item.place}</span>}
      </p>
      {end !== null && (
        <div className="dash-elapsed" aria-hidden="true">
          <div style={{ transform: `scaleX(${(minute - start) / (end - start)})` }} />
        </div>
      )}
    </>
  )
}

function Upcoming({ o, now }: { o: Occurrence; now: Date }) {
  const today = toDateStr(now)
  const isToday = o.date === today
  return (
    <>
      <Link className="dash-title" to={hrefFor(o.item)}>{o.item.title}</Link>
      <p className="dash-meta">
        <span>{isToday ? '' : `${formatDay(o.date, today)}, `}{formatTime(o.time!)}</span>
        {isToday && <span>in {duration(o.time! - minutesOf(now))}</span>}
        {o.item.place && <span>{o.item.place}</span>}
      </p>
    </>
  )
}

const duration = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`

const TICKABLE = ['assignment', 'task', 'goal']

function Attention({ now }: { now: Date }) {
  const store = useStore()
  const { top, more } = attention(useVisibleItems(), store.data.logs, now)
  const toast = useToast()
  const navigate = useNavigate()
  const box = useRef<HTMLDivElement>(null)
  const undo = useUndoDone()

  const save = (item: Item) => store.save('items', item).then(() => true, () => {
    toast('Could not save. Try again.')
    return false
  })
  const tick = async (item: Item) => {
    // The row is about to go, so keep keyboard users here. Now, not when the save lands: they may be typing elsewhere by then.
    box.current?.focus()
    if (!await save({ ...item, done: true })) return
    toast('Marked done', () => void undo(item).catch(() => toast('Could not undo. Check your connection.')))
  }

  return (
    <Panel title="Needs attention">
      <div ref={box} tabIndex={-1} className="dash-attention">
        {top.length === 0 ? <p className="dash-idle">Nothing needs attention</p> : (
          <ul>
            {top.map(item => (
              <li key={item.id} className={TICKABLE.includes(item.kind) ? undefined : 'dash-notick'}>
                <Row
                  title={item.title}
                  meta={when(item, item.date!, item.time, now)}
                  urgent={isUrgent(item, now)}
                  onToggle={TICKABLE.includes(item.kind) ? () => void tick(item) : undefined}
                  onOpen={() => navigate(hrefFor(item))}
                />
              </li>
            ))}
          </ul>
        )}
        {more > 0 && <Link className="btn btn-quiet dash-more" to="/calendar">{more} more</Link>}
      </div>
    </Panel>
  )
}
