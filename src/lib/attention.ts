import type { Item, ItemKind, ItemLog } from '../data/types'
import { daysBetween, minutesOf, toDateStr } from './dates'
import { endMinute } from './occurrences'

// How many days ahead each kind starts to need attention. Kinds not listed never do.
const WINDOWS: Partial<Record<ItemKind, number>> = { assignment: 7, task: 7, goal: 7, exam: 14, event: 7, contest: 2 }
const CAN_BE_OVERDUE: ItemKind[] = ['assignment', 'task', 'goal']
const WINS_TIES: ItemKind[] = ['assignment', 'exam', 'event']

// null when the item is not something still ahead of (or owed by) the person.
function pending(item: Item, now: Date): { days: number; overdue: boolean } | null {
  if (item.done || item.repeat || !item.date || WINDOWS[item.kind] === undefined) return null
  const days = daysBetween(toDateStr(now), item.date)
  const minute = minutesOf(now)
  if (CAN_BE_OVERDUE.includes(item.kind)) {
    return { days, overdue: days < 0 || (days === 0 && item.time !== null && item.time < minute) }
  }
  return days * 1440 + endMinute(item, item.date) > minute ? { days, overdue: false } : null
}

export function isUrgent(item: Item, now: Date): boolean {
  const state = pending(item, now)
  return state !== null && state.days <= 1
}

export function attention(items: Item[], logs: ItemLog[], now: Date): { top: Item[]; more: number } {
  const closed = new Set(logs.filter(l => l.status === 'done' || l.status === 'cancelled').map(l => `${l.itemId}:${l.date}`))
  const due = items
    .flatMap(item => {
      const state = pending(item, now)
      if (!state || state.days > WINDOWS[item.kind]! || closed.has(`${item.id}:${item.date}`)) return []
      return [{ item, ...state }]
    })
    // No time means due by the end of that day, so it sorts after the timed ones.
    .sort((a, b) =>
      Number(b.overdue) - Number(a.overdue)
      || a.days - b.days
      || (a.item.time ?? 1440) - (b.item.time ?? 1440)
      || Number(!WINS_TIES.includes(a.item.kind)) - Number(!WINS_TIES.includes(b.item.kind)))
  return { top: due.slice(0, 3).map(d => d.item), more: Math.max(0, due.length - 3) }
}
