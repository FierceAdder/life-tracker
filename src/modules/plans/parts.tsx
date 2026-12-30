// What the plans page, card and dashboard panel share.
import { dayInText } from '../../app/Dashboard/cardParts'
import { useLatestData, useStore } from '../../data/StoreContext'
import type { DateStr, Plan, PlanTask } from '../../data/types'
import { addDays, daysBetween } from '../../lib/dates'
import { dayTasks, isDone, planEnd, toggleTask } from '../../lib/plans'
import { useToast } from '../../ui'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Takes back the fields `before` → `after` changed, unless they have changed again since. */
function back<T extends object>(now: T, before: T, after: T): T {
  const out = { ...now }
  for (const k of Object.keys(after) as (keyof T)[]) if (!same(before[k], after[k]) && same(now[k], after[k])) out[k] = before[k]
  return out
}

/** Undo on the plan as it is now, so later ticks and edits stay. */
export function revert(now: Plan, before: Plan, after: Plan): Plan {
  const tasks = now.tasks.flatMap(t => {
    const was = before.tasks.find(x => x.id === t.id)
    const made = after.tasks.find(x => x.id === t.id)
    if (!made) return [t]
    if (!was) return [] // added by the change
    const out = back(t, was, made)
    // Ticks go date by date: a later tick of another day must not block this one.
    if (!same(was.done, made.done)) {
      const added = made.done.filter(d => !was.done.includes(d))
      out.done = [...t.done.filter(d => !added.includes(d)), ...was.done.filter(d => !made.done.includes(d) && !t.done.includes(d))]
    }
    return [out]
  })
  before.tasks.forEach((t, i) => {
    if (!after.tasks.some(x => x.id === t.id) && !tasks.some(x => x.id === t.id)) tasks.splice(i, 0, t)
  })
  return { ...back({ ...now, tasks: [] }, { ...before, tasks: [] }, { ...after, tasks: [] }), tasks }
}

export function usePlanActions() {
  const { save, remove } = useStore()
  const toast = useToast()
  const latest = useLatestData()
  const find = (id: string) => latest.current.plans.find(p => p.id === id)
  const failed = () => toast('Could not save. Check your connection.')

  function change(id: string, make: (plan: Plan) => Plan, message: string) {
    const before = find(id)
    if (!before) return
    const after = make(before)
    save('plans', after).then(() => toast(message, () => {
      const now = find(id) // deleted since: Undo must not bring it back
      if (now) save('plans', revert(now, before, after)).catch(failed)
    }), failed)
  }

  const tick = (plan: Plan, task: PlanTask, date: DateStr) => {
    const id = task.id
    const now = find(plan.id)?.tasks.find(t => t.id === id)
    if (now) change(plan.id, p => toggleTask(p, id, date), isDone(now, date) ? 'Marked not done' : 'Marked done')
  }

  function drop(id: string) {
    const gone = find(id)
    if (!gone) return
    remove('plans', id).then(() => toast('Plan deleted', () => { if (!find(id)) save('plans', gone).catch(failed) }), failed)
  }

  return { change, tick, drop }
}

/** "Day 4 of 28", or where the plan stands if it has not begun or is over. */
export function where(plan: Plan, today: DateStr): string {
  const end = planEnd(plan)
  if (today < plan.start) return `Starts ${dayInText(plan.start, today)}`
  if (end && today > end) return `Last day was ${dayInText(end, today)}`
  return `Day ${daysBetween(plan.start, today) + 1}${end ? ` of ${daysBetween(plan.start, end) + 1}` : ''}`
}

/** The first thing after today: planned on a day, or a period opening. */
export function nextUp(plans: Plan[], today: DateStr): { task: PlanTask; date: DateStr } | null {
  // shortcut: looks one year ahead, raise if plans ever leave longer gaps
  for (let i = 1; i <= 366; i++) {
    const date = addDays(today, i)
    for (const plan of plans) {
      const day = dayTasks(plan, date)
      const task = day.today.find(t => !isDone(t, date)) ?? day.windows.find(t => t.from === date)
      if (task) return { task, date }
    }
  }
  return null
}
