import { newId, type DateStr, type Routine, type SetEntry, type Workout } from '../data/types'

const localDate = (d: Date): DateStr =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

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
    date: localDate(now), startedAt: now.getTime(), endedAt: null, sets,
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
