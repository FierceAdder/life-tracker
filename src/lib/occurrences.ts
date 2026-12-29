import type { DateStr, Item, ItemLog, LogStatus } from '../data/types'
import { addDays, daysBetween, minutesOf, toDateStr, weekday } from './dates'

export interface Occurrence { item: Item; date: DateStr; time: number | null; endTime: number | null; status: LogStatus | null }

const lastDay = (item: Item, first: DateStr) => (!item.repeat && item.endDate && item.endDate > first ? item.endDate : first)

// When the occurrence starting on `first` is over, in minutes from the start of that day.
export function endMinute(item: Item, first: DateStr): number {
  const days = daysBetween(first, lastDay(item, first))
  if (item.endTime !== null) {
    // An end earlier than the start on a single day means it runs past midnight.
    const overnight = days === 0 && item.time !== null && item.endTime < item.time
    return (overnight ? 1 : days) * 1440 + item.endTime
  }
  return days === 0 && item.time !== null ? item.time + 60 : (days + 1) * 1440
}

export function occurrences(items: Item[], logs: ItemLog[], from: DateStr, to: DateStr): Occurrence[] {
  const statuses = new Map(logs.map(l => [`${l.itemId}:${l.date}`, l.status]))
  const found: Occurrence[] = []
  for (const item of items) {
    const { date: first, repeat } = item
    if (!first) continue
    const last = repeat ? (repeat.until ?? to) : lastDay(item, first)
    for (let date = first > from ? first : from; date <= last && date <= to; date = addDays(date, 1)) {
      if (repeat && !repeat.days.includes(weekday(date))) continue
      const starts = repeat !== null || date === first
      const ends = repeat !== null || date === last
      found.push({
        item, date,
        time: starts ? item.time : null,
        endTime: ends ? item.endTime : null,
        status: statuses.get(`${item.id}:${date}`) ?? (!repeat && item.done ? 'done' : null),
      })
    }
  }
  return found.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? -1) - (b.time ?? -1))
}

export function nowNext(items: Item[], logs: ItemLog[], now: Date): { now: Occurrence | null; next: Occurrence | null } {
  const today = toDateStr(now)
  const minute = minutesOf(now)
  // Reach back far enough to see the first day of anything still running, including overnight ones.
  const from = items.reduce(
    (min, i) => (!i.repeat && i.date && i.endDate && i.endDate >= today && i.date < min ? i.date : min),
    addDays(today, -1),
  )
  let current: Occurrence | null = null
  let next: Occurrence | null = null
  for (const o of occurrences(items, logs, from, addDays(today, 7))) {
    if (o.time === null || o.status === 'done' || o.status === 'cancelled') continue
    const offset = daysBetween(today, o.date) * 1440
    if (offset + o.time > minute) {
      next = o
      break
    }
    const end = o.item.endTime === null ? o.time + 60 : endMinute(o.item, o.date)
    if (offset + end > minute) current = o
  }
  return { now: current, next }
}
