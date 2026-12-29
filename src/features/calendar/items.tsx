// What the week and month views share: how one entry reads, and the list of a day.
import { useSyncExternalStore } from 'react'
import { daysBetween, formatTime, minutesOf, toDateStr } from '../../lib/dates'
import { isUrgent } from '../../lib/attention'
import type { Occurrence } from '../../lib/occurrences'
import type { DateStr, Item } from '../../data/types'
import type { Preset } from '../quickadd/QuickAdd'
import { Row } from '../../ui'

export type Open = (o: Occurrence) => void

export const startNew = (detail: Preset) => window.dispatchEvent(new CustomEvent('quickadd:open', { detail }))

const WIDE = '(min-width: 900px)'
export function useWide() {
  return useSyncExternalStore(
    change => {
      const query = window.matchMedia?.(WIDE)
      query?.addEventListener('change', change)
      return () => query?.removeEventListener('change', change)
    },
    () => window.matchMedia?.(WIDE).matches ?? true,
  )
}

/** "Friday 1 January" */
export function longDay(date: DateStr) {
  const [y, m, d] = date.split('-').map(Number)
  const at = new Date(y, m - 1, d)
  return `${at.toLocaleDateString('en-US', { weekday: 'long' })} ${d} ${at.toLocaleDateString('en-US', { month: 'long' })}`
}

// Colour never stands alone, so anything urgent says why.
function urgentWord(item: Item, now: Date): string {
  if (!isUrgent(item, now)) return ''
  const today = toDateStr(now)
  const owed = ['assignment', 'task', 'goal'].includes(item.kind)
  const last = item.endDate && item.endDate > item.date! ? item.endDate : item.date!
  if (owed) {
    const days = daysBetween(today, last)
    const time = last === item.date ? item.time : item.endTime
    if (days < 0 || (days === 0 && time !== null && time < minutesOf(now))) return 'Overdue'
    return days === 0 ? 'Due today' : 'Due tomorrow'
  }
  const start = daysBetween(today, item.date!)
  if (start >= 0) return start === 0 ? 'Today' : 'Tomorrow'
  return daysBetween(today, last) <= 0 ? 'Ends today' : 'Ends tomorrow'
}

export function describe({ item, time, endTime, status }: Occurrence, now: Date) {
  const clock = time !== null ? formatTime(time) : endTime !== null ? `until ${formatTime(endTime)}` : ''
  const exam = item.kind === 'exam'
  const word = urgentWord(item, now)
  const state = status === 'cancelled' ? 'Cancelled' : status === 'done' ? 'Done' : ''
  return {
    clock, exam, word, state,
    label: [item.title, clock, exam && 'Exam', word, state, item.place].filter(Boolean).join(', '),
    className: [exam && 'is-exam', word && 'is-urgent', status === 'cancelled' && 'is-cancelled', status === 'done' && 'is-done']
      .filter(Boolean).join(' '),
  }
}

export function DayList({ entries, onOpen }: { entries: Occurrence[]; onOpen: Open }) {
  const now = new Date()
  return (
    <ul className="cal-list">
      {entries.map(o => {
        const d = describe(o, now)
        return (
          <li key={o.item.id} className={d.className}>
            <Row title={o.item.title} meta={[d.clock || 'All day', d.exam && 'Exam', d.word, d.state, o.item.place].filter(Boolean).join(', ')}
              urgent={!!d.word} done={o.status === 'done'} onOpen={() => onOpen(o)} />
          </li>
        )
      })}
    </ul>
  )
}
