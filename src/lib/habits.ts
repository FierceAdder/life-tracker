import type { DateStr, Item, ItemLog } from '../data/types'
import { addDays } from './dates'
import { occurrences } from './occurrences'

/** Planned days done in a row up to today. Today only counts once it is done, and does not break the run before that. */
export function streak(habit: Item, logs: ItemLog[], today: DateStr): number {
  if (!habit.date) return 0
  const planned = occurrences([habit], logs, habit.date, today).filter(o => o.status !== 'cancelled').reverse()
  if (planned[0]?.date === today && planned[0].status !== 'done') planned.shift()
  const missed = planned.findIndex(o => o.status !== 'done')
  return missed < 0 ? planned.length : missed
}

/** For each day, how many habits were planned and how many of those were done. */
export function habitDays(habits: Item[], logs: ItemLog[], from: DateStr, days: number): { date: DateStr; planned: number; done: number }[] {
  const all = occurrences(habits, logs, from, addDays(from, days - 1)).filter(o => o.status !== 'cancelled')
  const sums = new Map(Array.from({ length: days }, (_, i) => [addDays(from, i), { planned: 0, done: 0 }]))
  for (const o of all) {
    const day = sums.get(o.date)
    if (!day) continue
    day.planned++
    if (o.status === 'done') day.done++
  }
  return [...sums].map(([date, sum]) => ({ date, ...sum }))
}
