import { lazy, Suspense } from 'react'
import { Empty, Facts } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { addDays, formatDay, toDateStr, weekday } from '../../lib/dates'
import { useWorkouts } from './drafts'
import './gym.css'

const MuscleGlance = lazy(() => import('./MuscleGlance'))

export default function GymCard() {
  const { all: workouts, unsaved, held } = useWorkouts()
  const today = toDateStr(useNow())
  const finished = workouts.filter(w => w.endedAt !== null)
  const last = [...finished].sort((a, b) => b.startedAt - a.startedAt)[0]
  const waiting = [...workouts.filter(w => unsaved.includes(w.id)).flatMap(w => w.sets), ...held.flatMap(h => h.sets)]
    .filter(s => s.done).length
  const notSaved = unsaved.length || held.length
    ? [{ key: 'unsaved', title: 'Not saved yet', meta: `${waiting} ticked ${waiting === 1 ? 'set' : 'sets'} on this device`, urgent: false }]
    : []
  if (!last && notSaved.length) return <Facts list={notSaved} />
  if (!last) return <Empty text="Your last workout and this week's count show here." add="Start a workout" to="/m/gym" />
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const count = finished.filter(w => w.date >= monday && w.date <= today).length
  return (
    <div className="gym-card">
    <div className="gym-card-body"><Suspense><MuscleGlance workouts={workouts} today={today} /></Suspense></div>
    <Facts list={[
      ...notSaved,
      { key: 'last', label: 'Last workout', title: last.name, meta: formatDay(last.date, today) },
      { key: 'week', title: `${count} workout${count === 1 ? '' : 's'} this week` },
    ]} />
    </div>
  )
}
