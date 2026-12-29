import type { DateStr, Workout } from '../../data/types'
import BodyMap from './BodyMap'
import { useMuscles } from './Muscles'

/** Front and back for the dashboard card, always the last 7 days. */
export default function MuscleGlance({ workouts, today }: { workouts: Workout[]; today: DateStr }) {
  const { levels, label } = useMuscles(workouts, today, 1)
  return <BodyMap pair levels={levels} label={label} />
}
