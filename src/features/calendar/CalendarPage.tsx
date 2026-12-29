import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { useVisibleItems } from '../../data/selectors'
import type { DateStr, Item } from '../../data/types'
import { addDays, daysBetween, formatTime, toDateStr, weekday } from '../../lib/dates'
import { occurrences, type Occurrence } from '../../lib/occurrences'
import ItemEditor from '../../modules/college/ItemEditor'
import { Button, Panel, Sheet, useToast } from '../../ui'
import { longDay } from './items'
import Month from './Month'
import Week from './Week'
import './calendar.css'

const VIEW = 'cal-view'
const monday = (d: DateStr) => addDays(d, -((weekday(d) + 6) % 7))
const validDay = (d: string | null): d is DateStr => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && addDays(d, 0) === d

// Same day of the month, or its last day when the month is shorter.
function addMonths(d: DateStr, n: number): DateStr {
  const [y, m, day] = d.split('-').map(Number)
  const last = new Date(y, m - 1 + n + 1, 0).getDate()
  return toDateStr(new Date(y, m - 1 + n, Math.min(day, last)))
}

const monthName = (d: DateStr) => {
  const [y, m] = d.split('-').map(Number)
  return `${new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' })} ${y}`
}

export default function CalendarPage() {
  const store = useStore()
  const items = useVisibleItems()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState(() => (sessionStorage.getItem(VIEW) === 'month' ? 'month' : 'week'))
  const [editing, setEditing] = useState<Item | null>(null)
  const [lesson, setLesson] = useState<Occurrence | null>(null)
  // Keeps "now" and "today" right while the page is left open.
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  const today = toDateStr(new Date())
  const asked = params.get('day')
  const day = validDay(asked) ? asked : today
  const go = (to: DateStr) => setParams({ day: to }, { replace: true })
  const month = view === 'month'
  const step = (n: number) => go(month ? addMonths(day, n) : addDays(day, 7 * n))

  const start = monday(month ? `${day.slice(0, 7)}-01` : day)
  // Whole weeks up to the end of the month.
  const length = month ? Math.ceil((daysBetween(start, addDays(addMonths(`${day.slice(0, 7)}-01`, 1), -1)) + 1) / 7) * 7 : 7
  const days = Array.from({ length }, (_, i) => addDays(start, i))
  // Habits repeat daily and would bury everything else.
  const entries = occurrences(items.filter(i => i.kind !== 'habit'), store.data.logs, start, days[length - 1])

  const open = (o: Occurrence) => (o.item.kind === 'class' && o.item.repeat && o.item.source === 'user' ? setLesson(o) : setEditing(o.item))

  const show = (next: string) => {
    sessionStorage.setItem(VIEW, next)
    setView(next)
  }

  return (
    <div className="cal-page">
      <header className="cal-top">
        <h1>{month ? monthName(day) : `${longDay(start).replace(/^\S+ /, '')} to ${longDay(days[6]).replace(/^\S+ /, '')}`}</h1>
        <div className="cal-controls" role="toolbar" aria-label="Calendar">
          <span className="cal-switch">
            <Button variant={month ? 'quiet' : 'solid'} aria-pressed={!month} onClick={() => show('week')}>Week</Button>
            <Button variant={month ? 'solid' : 'quiet'} aria-pressed={month} onClick={() => show('month')}>Month</Button>
          </span>
          <span className="cal-switch">
            <Button onClick={() => step(-1)}>Previous</Button>
            <Button onClick={() => go(today)}>Today</Button>
            <Button onClick={() => step(1)}>Next</Button>
          </span>
        </div>
      </header>
      <Panel>
        {month
          ? <Month days={days} day={day} entries={entries} onDay={go} onOpen={open} />
          : <Week days={days} entries={entries} onOpen={open} />}
      </Panel>
      {lesson && <Lesson entry={lesson} onClose={() => setLesson(null)} onEdit={() => { setEditing(lesson.item); setLesson(null) }} />}
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

// Like CancelClass on the college screens, but its button says which thing is being cancelled.
function Lesson({ entry: { item, date, status }, onClose, onEdit }: { entry: Occurrence; onClose: () => void; onEdit: () => void }) {
  const store = useStore()
  const toast = useToast()
  const id = `${item.id}:${date}`
  const cancelled = status === 'cancelled'

  const flip = () => {
    const before = store.data.logs.find(l => l.id === id)
    const failed = () => toast('Could not save. Check your connection.')
    onClose()
    if (cancelled) {
      store.remove('logs', id).catch(failed)
      return
    }
    store.save('logs', { id, itemId: item.id, date, status: 'cancelled' }).then(
      () => toast(`Cancelled ${item.title} on ${longDay(date)}`, () => {
        // Attendance may already have marked this day: put that back rather than dropping it.
        ;(before ? store.save('logs', before) : store.remove('logs', id)).catch(failed)
      }),
      failed,
    )
  }

  return (
    <Sheet open onClose={onClose} title={item.title}>
      <p>{longDay(date)}{item.time !== null && `, ${formatTime(item.time)}`}{item.endTime !== null && ` to ${formatTime(item.endTime)}`}</p>
      {item.place && <p>{item.place}</p>}
      {cancelled && <p>Cancelled for this day.</p>}
      <div className="cal-actions">
        <Button onClick={onEdit}>Edit all</Button>
        <Button variant="solid" onClick={flip}>{cancelled ? 'Restore' : 'Cancel this class'}</Button>
      </div>
    </Sheet>
  )
}
