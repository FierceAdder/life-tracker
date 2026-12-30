import type { DateStr, GoalDetail, Item } from '../data/types'
import { addDays, daysBetween } from './dates'

export const NO_DETAIL: GoalDetail = { aspect: '', from: 0, steps: [], history: [] }
export const detail = (goal: Item): GoalDetail => ({ ...NO_DETAIL, ...goal.goal })

const tidy = (n: number) => +n.toFixed(4) // 0.1 + 0.2
/** True for goals that count down, such as a time or a weight. */
const down = (goal: Item) => !!goal.progress && detail(goal).from > goal.progress.target

/** How much is left on the count, never below 0. */
export function togo(goal: Item): number {
  if (!goal.progress) return 0
  const { have, target } = goal.progress
  return tidy(Math.max(0, down(goal) ? have - target : target - have))
}

/** 0 to 1. From the count if there is one, otherwise from the steps. Null when there is nothing to measure. */
export function fraction(goal: Item): number | null {
  if (goal.done) return 1
  const { from, steps } = detail(goal)
  if (goal.progress) {
    const { have, target } = goal.progress
    const start = down(goal) ? from : Math.min(from, target)
    return start === target ? Number(have >= target) : Math.min(1, Math.max(0, (have - start) / (target - start)))
  }
  return steps.length ? steps.filter(s => s.done).length / steps.length : null
}

export const reached = (goal: Item) => fraction(goal) === 1

const KEPT = 400 // days of history, so a row stays far below the database's size limit

/** The goal with a new count, remembered for the day. */
export function withCount(goal: Item, have: number, today: DateStr): Item {
  if (!goal.progress) return goal
  const d = detail(goal)
  // The first change also keeps where it stood before, so there is something to compare with.
  const before = d.history.length ? d.history : [{ date: addDays(today, -1), have: goal.progress.have }]
  const history = [...before.filter(h => h.date < today), { date: today, have: tidy(have) }].slice(-KEPT)
  return { ...goal, progress: { ...goal.progress, have: tidy(have) }, goal: { ...d, history } }
}

/** The day the target is reached if the last 28 days go on as they went. Null when that cannot be said. */
export function forecast(goal: Item, today: DateStr): DateStr | null {
  if (!goal.progress || !togo(goal)) return null
  const { history } = detail(goal)
  const since = addDays(today, -28)
  const start = history.filter(h => h.date <= since).at(-1) ?? history[0]
  if (!start) return null
  const days = daysBetween(start.date, today)
  const moved = (goal.progress.have - start.have) * (down(goal) ? -1 : 1)
  if (days < 3 || moved <= 0) return null
  const left = Math.ceil(togo(goal) / (moved / days))
  return left > 3650 ? null : addDays(today, left)
}

/** Goals by part of life, in the order each part first appears; goals without one come last. */
export function byAspect(goals: Item[]): { aspect: string; goals: Item[]; share: number | null }[] {
  const names = [...new Set(goals.map(g => detail(g).aspect))].sort((a, b) => Number(!a) - Number(!b))
  return names.map(aspect => {
    const own = goals.filter(g => detail(g).aspect === aspect)
    const measured = own.flatMap(g => fraction(g) ?? [])
    return { aspect, goals: own, share: measured.length ? measured.reduce((a, b) => a + b, 0) / measured.length : null }
  })
}
