import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { useLatestData, useStore } from '../../data/StoreContext'
import type { GymPlan, Routine } from '../../data/types'
import { startWorkout } from '../../lib/gym'
import { quietly, useWorkouts } from './drafts'
import type { planRows } from './planRows'

/** Starts a workout and opens it. */
export function useStart() {
  const workouts = useWorkouts()
  const navigate = useNavigate()
  return (from: Routine | null) => {
    const workout = startWorkout(from, workouts.all, new Date())
    quietly(workouts.save(workout))
    navigate(`/m/gym?live=${workout.id}`)
  }
}

/** Saves routines and the plan that uses them. Safe to call again with the same rows after a failure. */
export function useSavePlan() {
  const store = useStore()
  const latest = useLatestData()
  const busy = useRef(false)
  return async (rows: Partial<ReturnType<typeof planRows>>, plan: GymPlan | null): Promise<void> => {
    if (busy.current) return
    busy.current = true
    try {
      const have = latest.current.profile.customExercises
      const fresh = (rows.customExercises ?? []).filter(e => !have.some(h => h.id === e.id))
      // Exercises, then the routines that name them, then the plan that names those: nothing ever points at a gap.
      if (fresh.length) await store.saveProfile({ customExercises: [...have, ...fresh] })
      for (const r of rows.routines ?? []) await store.save('routines', r)
      await store.saveProfile({ gymPlan: plan })
    } finally {
      busy.current = false
    }
  }
}
