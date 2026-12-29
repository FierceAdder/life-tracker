// What the top of the dashboard and the module cards share.
import { Link } from 'react-router'
import type { DateStr, Item, ItemLog } from '../../data/types'
import { daysBetween, formatDay, formatTime, minutesOf, toDateStr, addDays } from '../../lib/dates'
import { isUrgent } from '../../lib/attention'
import { endMinute, occurrences } from '../../lib/occurrences'

export function hrefFor(item: Item): string {
  if (item.module === 'tracker') return item.areaId ? `/tracker/${item.areaId}` : '/'
  if (item.module === 'college' && item.areaId) return `/subject/${item.areaId}`
  return `/m/${item.module}`
}

// formatDay capitalises for the start of a line; this one sits inside a sentence.
export const dayInText = (date: DateStr, today: DateStr) => formatDay(date, today).replace(/^T(?=oday|omorrow)/, 't')

/** When something is due or starts, in words: urgency must never rest on colour alone. */
export function when(item: Item, date: DateStr, time: number | null, now: Date): string {
  const today = toDateStr(now)
  const days = daysBetween(today, date)
  const owed = item.kind === 'assignment' || item.kind === 'task' || item.kind === 'goal'
  const at = time === null ? '' : `, ${formatTime(time)}`
  if (owed && (days < 0 || (days === 0 && time !== null && time < minutesOf(now)))) {
    if (days === 0) return `Overdue since ${formatTime(time!)}`
    if (days === -1) return 'Overdue since yesterday'
    if (days < -6) return `Overdue since ${formatDay(date, today)}`
    return `Overdue since ${new Date(`${date}T12:00`).toLocaleDateString('en-US', { weekday: 'short' })}`
  }
  if (days < 0) return `On now, until ${dayInText(item.endDate ?? today, today)}`
  if (days === 0) return (owed ? 'Due today' : 'Today') + at
  if (days === 1) return `Tomorrow${at}`
  return (owed ? 'Due ' : '') + formatDay(date, today) + at
}

/** Exams, contests or events not yet over, soonest first, each listed once. */
export function upcoming(items: Item[], logs: ItemLog[], now: Date): { item: Item; date: DateStr; time: number | null }[] {
  const today = toDateStr(now)
  const seen = new Set<string>()
  return occurrences(items, logs, today, addDays(today, 365)).flatMap(o => {
    // A multi-day event counts from its first day, not from today.
    const date = o.item.repeat ? o.date : o.item.date!
    const over = daysBetween(today, date) * 1440 + endMinute(o.item, date) <= minutesOf(now)
    if (seen.has(o.item.id) || over || o.status === 'done' || o.status === 'cancelled') return []
    seen.add(o.item.id)
    return [{ item: o.item, date, time: o.item.time }]
  })
}

/** Open things with the nearest date first; undated ones last. */
export const byDate = (a: Item, b: Item) => (a.date ?? '9999').localeCompare(b.date ?? '9999')

export function Empty({ text, add, to }: { text: string; add: string; to: string }) {
  return (
    <div className="dash-empty">
      <p>{text}</p>
      <Link className="btn btn-quiet" to={to}>{add}</Link>
    </div>
  )
}

/** The next thing in a card: how far off it is, large, then what it is. */
export function Lead({ item, date, time, now }: { item: Item; date: DateStr; time: number | null; now: Date }) {
  const days = daysBetween(toDateStr(now), date)
  return (
    <div className={isUrgent(item, now) ? 'dash-lead is-urgent' : 'dash-lead'}>
      <strong>{days < 0 ? 'On now' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`}</strong>
      <span className="dash-fact">{item.title}</span>
      <span className="row-meta">{when(item, date, time, now)}</span>
    </div>
  )
}

export function Facts({ list }: { list: { key: string; label?: string; title: string; meta?: string; urgent?: boolean }[] }) {
  return (
    <ul className="dash-list">
      {list.map(f => (
        <li key={f.key} className={f.urgent ? 'is-urgent' : undefined}>
          {f.label && <span className="dash-label">{f.label}</span>}
          <span className="dash-fact">{f.title}</span>
          {f.meta && <span className="row-meta">{f.meta}</span>}
        </li>
      ))}
    </ul>
  )
}
