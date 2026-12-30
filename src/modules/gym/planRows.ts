// Turns a checked plan into rows to save. Pure, so it can be tested without a screen.
import { newId, type Exercise, type GymPlan, type Routine } from '../../data/types'

export interface PlanExercise { exerciseId: string | null; written: string; muscle: string; sets: number; reps: string }
export interface PlanDay { name: string; weekdays: number[]; exercises: PlanExercise[] }
export interface PlanResult { days: PlanDay[]; preview: string | null }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * A routine with the same name is replaced, keeping its id so that its history stays with it. Exercises that are not
 * in the list become the person's own. Days without weekdays make a plan that goes one after another.
 */
export function planRows(days: PlanDay[], known: Exercise[], routines: Routine[]): { routines: Routine[]; customExercises: Exercise[]; plan: GymPlan } {
  const customExercises: Exercise[] = []
  const idOf = (x: PlanExercise): string => {
    if (x.exerciseId) return x.exerciseId
    const found = [...known, ...customExercises].find(e => same(e.name, x.written))
    if (found) return found.id
    const own = { id: newId(), name: x.written.trim(), muscles: x.muscle ? [x.muscle] : [] }
    customExercises.push(own)
    return own.id
  }
  const taken = new Set<string>()
  const rows = days.map((d): Routine => {
    const old = routines.find(r => same(r.name, d.name) && !taken.has(r.id))
    const id = old?.id ?? newId()
    taken.add(id)
    const exercises: Routine['exercises'] = []
    for (const x of d.exercises) {
      const exerciseId = idOf(x)
      // An exercise appears once: a workout groups its sets by exercise.
      const twice = exercises.find(e => e.exerciseId === exerciseId)
      if (twice) twice.sets = Math.min(20, twice.sets + x.sets)
      else exercises.push({ exerciseId, sets: x.sets, ...(x.reps.trim() && { reps: x.reps.trim() }) })
    }
    return { id, name: d.name.trim(), exercises }
  })
  const week: GymPlan['week'] = Array(7).fill(null)
  days.forEach((d, i) => d.weekdays.forEach(w => { week[w] ??= rows[i].id }))
  return { routines: rows, customExercises, plan: { kind: week.some(Boolean) ? 'week' : 'order', week, order: rows.map(r => r.id) } }
}
