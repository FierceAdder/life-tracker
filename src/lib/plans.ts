// Imported plans: what is planned when, what is left, and moving it. Sums only; nothing here decides for the person.
import type { DateStr, Plan, PlanTask } from '../data/types'
import { addDays, daysBetween, weekday } from './dates'

/** day = on one day, window = any time between two dates, repeat = on set weekdays, any = no date. */
export type TaskKind = 'day' | 'window' | 'repeat' | 'any'
export const taskKind = (t: PlanTask): TaskKind =>
  t.weekdays.length ? 'repeat' : !t.to ? 'any' : t.from === t.to ? 'day' : 'window'

const happens = (t: PlanTask, date: DateStr) =>
  t.weekdays.includes(weekday(date)) && (!t.from || date >= t.from) && (!t.to || date <= t.to)

/** Every date a repeating task is planned on, up to and including `until`. */
function dates(t: PlanTask, start: DateStr, until: DateStr): DateStr[] {
  const from = t.from ?? start
  const to = t.to && t.to < until ? t.to : until
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i)).filter(d => happens(t, d))
}

export const isDone = (t: PlanTask, date: DateStr) => (t.weekdays.length ? t.done.includes(date) : t.done.length > 0)

/** The last day of the plan; null when nothing in it has an end. */
export const planEnd = (plan: Plan): DateStr | null =>
  plan.tasks.reduce<DateStr | null>((last, t) => (t.to && (!last || t.to > last) ? t.to : last), null)

export interface DayTasks { today: PlanTask[]; windows: PlanTask[]; late: PlanTask[]; any: PlanTask[] }
/**
 * What a day holds. `today`: planned on it. `windows`: may be done on it, soonest end first.
 * `late`: should have been done before it. `any`: no date. A one-off ticked on this day stays in its list, ticked;
 * one ticked on another day is left out. Missed days of a repeating task are not owed.
 */
export function dayTasks(plan: Plan, date: DateStr): DayTasks {
  const out: DayTasks = { today: [], windows: [], late: [], any: [] }
  for (const t of plan.tasks) {
    const kind = taskKind(t)
    if (kind === 'repeat') {
      if (happens(t, date)) out.today.push(t)
    } else if (t.done.length && t.done[0] !== date) continue
    else if (kind === 'any') out.any.push(t)
    else if (t.to! < date) out.late.push(t)
    else if (kind === 'day') { if (t.to === date) out.today.push(t) }
    else if (!t.from || t.from <= date) out.windows.push(t)
  }
  out.windows.sort((a, b) => a.to!.localeCompare(b.to!))
  out.late.sort((a, b) => a.to!.localeCompare(b.to!))
  return out
}

/** Ticks or unticks a task; for a repeating one, on that date only. */
export function toggleTask(plan: Plan, id: string, date: DateStr): Plan {
  return {
    ...plan, tasks: plan.tasks.map(t => (t.id !== id ? t : {
      ...t, done: isDone(t, date) ? (t.weekdays.length ? t.done.filter(d => d !== date) : []) : [...t.done, date],
    })),
  }
}

/** Repeating tasks count once per planned day; one without an end counts up to `today`. */
export function planProgress(plan: Plan, today: DateStr): { done: number; total: number } {
  let done = 0
  let total = 0
  for (const t of plan.tasks) {
    if (!t.weekdays.length) {
      total++
      done += Number(t.done.length > 0)
      continue
    }
    const all = dates(t, plan.start, t.to ?? planEnd(plan) ?? today)
    total += all.length
    done += all.filter(d => t.done.includes(d)).length
  }
  return { done, total }
}

/** Moves everything not done yet by `days`. What is done stays where it was. */
export function shiftPlan(plan: Plan, days: number, today: DateStr): Plan {
  const move = (d: DateStr | null) => d && addDays(d, days)
  return {
    ...plan, tasks: plan.tasks.map(t => {
      if (!t.weekdays.length) return t.done.length ? t : { ...t, from: move(t.from), to: move(t.to) }
      // One that is under way keeps its start, or the days already ticked would fall outside it.
      return t.to && t.to < today ? t : { ...t, from: t.from && t.from > today ? move(t.from) : t.from, to: move(t.to) }
    }),
  }
}

/** Puts one late task on `today`. */
export const moveToToday = (plan: Plan, id: string, today: DateStr): Plan =>
  ({ ...plan, tasks: plan.tasks.map(t => (t.id === id ? { ...t, from: today, to: today } : t)) })

// What the reader gives back: days counted from 1, so the person can choose when the plan starts.
export interface PlanDraftTask { text: string; note: string; part: string; fromDay: number | null; toDay: number | null; weekdays: number[] }
export interface PlanDraft {
  title: string
  goal: { text: string; target: number | null; unit: string; byDay: number | null } | null
  start: DateStr | null         // printed in the document; null = the person picks
  startsMonday: boolean         // the document counts in weeks, so day 1 is a Monday
  tasks: PlanDraftTask[]
}

/** The draft as a plan starting on `start`. */
export function fromDraft(draft: PlanDraft, id: string, start: DateStr): Plan {
  const on = (day: number | null) => (day === null ? null : addDays(start, day - 1))
  return {
    id, title: draft.title.trim(), goal: draft.goal?.text.trim() ?? '', goalId: null, start, ended: false,
    tasks: draft.tasks.map((t, i) => ({
      id: `t${i + 1}`, text: t.text.trim(), note: t.note.trim(), part: t.part.trim(),
      from: on(t.fromDay ?? (t.weekdays.length ? 1 : t.toDay)), to: on(t.toDay ?? (t.weekdays.length ? null : t.fromDay)), weekdays: t.weekdays, done: [],
    })),
  }
}

/** A saved row may hold 100 KB; this leaves room for the ticks. */
export const tooBig = (plan: Plan) => new TextEncoder().encode(JSON.stringify(plan)).length > 80_000
