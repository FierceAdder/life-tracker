import { addDays, toDateStr, weekday } from './dates'
import { newId, type DateStr, type Exercise, type GymPlan, type Routine, type SetEntry, type Workout } from '../data/types'

// Unfinished workouts are never history.
const finished = (workouts: Workout[]) => workouts.filter(w => w.endedAt !== null)

const counts = (s: SetEntry, exerciseId: string) => s.exerciseId === exerciseId && s.done && s.reps > 0
const beats = (a: SetEntry, b: SetEntry) => a.weight > b.weight || (a.weight === b.weight && a.reps > b.reps)
const best = (sets: SetEntry[]) => sets.reduce<SetEntry | null>((top, s) => (!top || beats(s, top) ? s : top), null)

export function lastSets(workouts: Workout[], exerciseId: string, excludeId?: string): SetEntry[] {
  const done = (w: Workout) => w.sets.filter(s => s.exerciseId === exerciseId && s.done)
  const latest = finished(workouts)
    .filter(w => w.id !== excludeId && done(w).length > 0)
    .sort((a, b) => b.startedAt - a.startedAt)[0]
  return latest ? done(latest) : []
}

export function startWorkout(routine: Routine | null, workouts: Workout[], now: Date): Workout {
  const sets = (routine?.exercises ?? []).flatMap(({ exerciseId, sets, reps }) => {
    const last = lastSets(workouts, exerciseId)
    const planned = parseInt(reps ?? '') || 0 // the lower end of 8-12
    return Array.from({ length: sets }, (_, i) => {
      const from = last[i] ?? last.at(-1)
      return { exerciseId, weight: from?.weight ?? 0, reps: from?.reps ?? planned, done: false }
    })
  })
  return {
    id: newId(), routineId: routine?.id ?? null, name: routine?.name ?? 'Workout',
    date: toDateStr(now), startedAt: now.getTime(), endedAt: null, sets,
  }
}

export function bestSet(workouts: Workout[], exerciseId: string): SetEntry | null {
  return best(finished(workouts).flatMap(w => w.sets.filter(s => counts(s, exerciseId))))
}

export function isNewBest(set: SetEntry, earlier: Workout[]): boolean {
  if (!counts(set, set.exerciseId)) return false
  const top = bestSet(earlier, set.exerciseId)
  return !top || beats(set, top)
}

export function progress(workouts: Workout[], exerciseId: string): { date: DateStr; weight: number; reps: number }[] {
  const dates = [...new Set(finished(workouts).map(w => w.date))].sort()
  return dates.flatMap(date => {
    const top = bestSet(workouts.filter(w => w.date === date), exerciseId)
    return top ? [{ date, weight: top.weight, reps: top.reps }] : []
  })
}

/** The parts of the body the figure can light, with the muscle names the exercise list uses for them. */
export const REGIONS = [
  { id: 'chest', name: 'Chest', muscles: ['chest'] },
  { id: 'deltoids', name: 'Shoulders', muscles: ['shoulders'] },
  { id: 'upper-back', name: 'Upper back', muscles: ['lats', 'middle back'] },
  { id: 'trapezius', name: 'Traps', muscles: ['traps'] },
  { id: 'lower-back', name: 'Lower back', muscles: ['lower back'] },
  { id: 'biceps', name: 'Biceps', muscles: ['biceps'] },
  { id: 'triceps', name: 'Triceps', muscles: ['triceps'] },
  { id: 'forearm', name: 'Forearms', muscles: ['forearms'] },
  { id: 'abs', name: 'Abs', muscles: ['abdominals'] },
  { id: 'gluteal', name: 'Glutes', muscles: ['glutes', 'abductors'] },
  { id: 'quadriceps', name: 'Quads', muscles: ['quadriceps'] },
  { id: 'hamstring', name: 'Hamstrings', muscles: ['hamstrings'] },
  { id: 'adductors', name: 'Inner thighs', muscles: ['adductors'] },
  { id: 'calves', name: 'Calves', muscles: ['calves'] },
  { id: 'neck', name: 'Neck', muscles: ['neck'] },
] as const
export type RegionId = (typeof REGIONS)[number]['id']

export const regionsOf = (exercise: Exercise | undefined): RegionId[] =>
  REGIONS.filter(r => r.muscles.some(m => exercise?.muscles.includes(m))).map(r => r.id)

/** Ticked sets per part of the body from one day to another, a workout still going on included. */
export function regionSets(workouts: Workout[], exercises: Exercise[], from: DateStr, to: DateStr): Record<RegionId, number> {
  const sums = Object.fromEntries(REGIONS.map(r => [r.id, 0])) as Record<RegionId, number>
  const known = new Map(exercises.map(e => [e.id, regionsOf(e)]))
  for (const w of workouts) {
    if (w.date < from || w.date > to) continue
    for (const s of w.sets) if (s.done) for (const id of known.get(s.exerciseId) ?? []) sums[id]++
  }
  return sums
}

/** Ticked sets in each of the last `weeks` weeks, Monday first, this week last. */
export function weeklySets(workouts: Workout[], today: DateStr, weeks: number): { from: DateStr; sets: number; workouts: number }[] {
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  return Array.from({ length: weeks }, (_, i) => {
    const from = addDays(monday, (i - weeks + 1) * 7)
    const own = finished(workouts).filter(w => w.date >= from && w.date < addDays(from, 7))
    return { from, workouts: own.length, sets: own.reduce((n, w) => n + w.sets.filter(s => s.done).length, 0) }
  })
}

/** The routine a weekday plan has for a date. Null for a rest day, or a routine deleted since. */
export function plannedOn(plan: GymPlan | null, routines: Routine[], date: DateStr): Routine | null {
  return (plan?.kind === 'week' && routines.find(r => r.id === plan.week[weekday(date)])) || null
}

/** What the plan says to train next, and on which day. `date` is null for a plan that only has an order. */
export function nextPlanned(plan: GymPlan | null, routines: Routine[], workouts: Workout[], today: DateStr): { routine: Routine; date: DateStr | null } | null {
  if (!plan) return null
  const done = finished(workouts)
  if (plan.kind === 'week') {
    for (let i = 0; i < 8; i++) {
      const date = addDays(today, i)
      const routine = plannedOn(plan, routines, date)
      if (routine && !(i === 0 && done.some(w => w.date === today && w.routineId === routine.id))) return { routine, date }
    }
    return null
  }
  const order = plan.order.flatMap(id => routines.find(r => r.id === id) ?? [])
  if (!order.length) return null
  const last = done.filter(w => order.some(r => r.id === w.routineId)).sort((a, b) => b.startedAt - a.startedAt)[0]
  return { routine: order[(order.findIndex(r => r.id === last?.routineId) + 1) % order.length], date: null }
}

/** Ticked sets for every day of the last `weeks` weeks, Monday first, up to the end of this week. */
export function dailySets(workouts: Workout[], today: DateStr, weeks: number): { date: DateStr; sets: number }[] {
  const from = addDays(today, -((weekday(today) + 6) % 7) - (weeks - 1) * 7)
  const sums = new Map<DateStr, number>()
  for (const w of finished(workouts)) sums.set(w.date, (sums.get(w.date) ?? 0) + w.sets.filter(s => s.done).length)
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i)).map(date => ({ date, sets: sums.get(date) ?? 0 }))
}
