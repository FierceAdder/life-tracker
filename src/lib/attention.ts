import type { Item, ItemKind, ItemLog } from '../data/types'
import { daysBetween, minutesOf, toDateStr } from './dates'
import { endMinute } from './occurrences'

// How many days ahead each kind starts to need attention. Kinds not listed never do.
const WINDOWS: Partial<Record<ItemKind, number>> = { assignment: 7, task: 7, goal: 7, exam: 14, event: 7, contest: 2 }
const CAN_BE_OVERDUE: ItemKind[] = ['assignment', 'task', 'goal']
const WINS_TIES: ItemKind[] = ['assignment', 'exam', 'event']

interface Pending { days: number; time: number | null; overdue: boolean; running: boolean; urgent: boolean }

// null when the item is not something still ahead of (or owed by) the person.
function pending(item: Item, now: Date): Pending | null {
  if (item.done || item.repeat || !item.date || WINDOWS[item.kind] === undefined) return null
  const today = toDateStr(now)
  const minute = minutesOf(now)
  const multiDay = item.endDate !== null && item.endDate > item.date
  const start = daysBetween(today, item.date)
  if (CAN_BE_OVERDUE.includes(item.kind)) {
    // Owed on the last day, where the end time applies (the start time belongs to the first).
    const days = multiDay ? daysBetween(today, item.endDate!) : start
    const time = multiDay ? item.endTime : item.time
    const overdue = days < 0 || (days === 0 && time !== null && time < minute)
    return { days, time, overdue, running: false, urgent: days <= 1 }
  }
  const end = start * 1440 + endMinute(item, item.date)
  if (end <= minute) return null
  const soon = (day: number) => day === 0 || day === 1
  const urgent = soon(start) || soon(Math.floor((end - 1) / 1440))
  // Already started on an earlier day: counts as today, behind what is actually due today.
  return start < 0
    ? { days: 0, time: null, overdue: false, running: true, urgent }
    : { days: start, time: item.time, overdue: false, running: false, urgent }
}

export function isUrgent(item: Item, now: Date): boolean {
  return pending(item, now)?.urgent ?? false
}

export function attention(items: Item[], logs: ItemLog[], now: Date): { top: Item[]; more: number } {
  const closed = new Set(logs.filter(l => l.status === 'done' || l.status === 'cancelled').map(l => `${l.itemId}:${l.date}`))
  const due = items
    .flatMap(item => {
      const state = pending(item, now)
      const logged = [item.date, item.endDate].some(date => closed.has(`${item.id}:${date}`))
      if (!state || state.days > WINDOWS[item.kind]! || logged) return []
      return [{ item, ...state }]
    })
    // No time means due by the end of that day, so it sorts after the timed ones.
    .sort((a, b) =>
      Number(b.overdue) - Number(a.overdue)
      || a.days - b.days
      || Number(a.running) - Number(b.running)
      || (a.time ?? 1440) - (b.time ?? 1440)
      || Number(!WINS_TIES.includes(a.item.kind)) - Number(!WINS_TIES.includes(b.item.kind)))
  return { top: due.slice(0, 3).map(d => d.item), more: Math.max(0, due.length - 3) }
}
