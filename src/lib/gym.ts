import { addDays, toDateStr, weekday } from './dates'
import { newId, type DateStr, type Exercise, type Routine, type SetEntry, type Workout } from '../data/types'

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
  const sets = (routine?.exercises ?? []).flatMap(({ exerciseId, sets }) => {
    const last = lastSets(workouts, exerciseId)
    return Array.from({ length: sets }, (_, i) => {
      const from = last[i] ?? last.at(-1)
      return { exerciseId, weight: from?.weight ?? 0, reps: from?.reps ?? 0, done: false }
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
