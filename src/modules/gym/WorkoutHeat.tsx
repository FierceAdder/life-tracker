import type { CSSProperties } from 'react'
import type { DateStr, Workout } from '../../data/types'
import { formatDay } from '../../lib/dates'
import { dailySets } from '../../lib/gym'
import './gym.css'

const FULL = 20 // sets in a day that light a square completely: a scale for the picture, not a target

/** A square a day, a column a week: the brighter, the more sets. */
export default function WorkoutHeat({ workouts, today, weeks }: { workouts: Workout[]; today: DateStr; weeks: number }) {
  const days = dailySets(workouts, today, weeks)
  const trained = days.filter(d => d.sets).length
  const label = `Trained on ${trained} ${trained === 1 ? 'day' : 'days'} in the last ${weeks} weeks`
  return (
    <figure className="gym-heat">
      <div role="img" aria-label={`${label}.`}>
        {days.map(d => (
          <i key={d.date} className={d.date > today ? 'is-ahead' : d.date === today ? 'is-today' : undefined}
            title={d.date > today ? undefined : `${formatDay(d.date, today)}: ${d.sets ? `${d.sets} sets` : 'no workout'}`}
            style={{ '--level': d.sets ? Math.min(1, .3 + (.7 * d.sets) / FULL) : 0 } as CSSProperties} />
        ))}
      </div>
      <figcaption aria-hidden="true">{label}</figcaption>
    </figure>
  )
}
