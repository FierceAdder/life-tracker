import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { Facts } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useStore } from '../../data/StoreContext'
import { addDays, formatDay, toDateStr, weekday } from '../../lib/dates'
import { nextPlanned } from '../../lib/gym'
import { Button } from '../../ui'
import { useWorkouts } from './drafts'
import { planLine, PlanWeek } from './Plan'
import { useStart } from './usePlan'
import WorkoutHeat from './WorkoutHeat'
import './gym.css'

const MuscleGlance = lazy(() => import('./MuscleGlance'))

export default function GymCard() {
  const { all: workouts, unsaved, held } = useWorkouts()
  const { routines, profile } = useStore().data
  const start = useStart()
  const today = toDateStr(useNow())
  const finished = workouts.filter(w => w.endedAt !== null)
  const last = [...finished].sort((a, b) => b.startedAt - a.startedAt)[0]
  const current = workouts.find(w => w.endedAt === null)
  const waiting = [...workouts.filter(w => unsaved.includes(w.id)).flatMap(w => w.sets), ...held.flatMap(h => h.sets)]
    .filter(s => s.done).length
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const count = finished.filter(w => w.date >= monday && w.date <= today).length

  const plan = profile.gymPlan
  const next = nextPlanned(plan, routines, workouts, today)
  // Offered only when it is due: today's workout, or the next in a plan without weekdays.
  const due = !current && next && (next.date === null || next.date === today) ? next.routine : null

  return (
    <div className="gym-card">
      <div className="gym-card-body"><Suspense><MuscleGlance workouts={workouts} today={today} /></Suspense></div>
      <div className="gym-card-side">
        {(unsaved.length > 0 || held.length > 0) && (
          <Facts list={[{ key: 'unsaved', title: 'Not saved yet', meta: `${waiting} ticked ${waiting === 1 ? 'set' : 'sets'} on this device` }]} />
        )}
        <div className="gym-today">
          <p>{current ? `${current.name} in progress` : planLine(plan, routines, workouts, today) || 'No plan yet'}</p>
          {current ? <Link className="btn btn-solid" to={`/m/gym?live=${current.id}`}>Continue</Link>
            : due ? <Button variant="solid" onClick={() => start(due)}>Start {due.name}</Button>
            : !plan && <Link className="btn btn-quiet" to="/m/gym?plan=1">Set up your plan</Link>}
        </div>
        {plan?.kind === 'week' && <PlanWeek workouts={workouts} today={today} />}
        <WorkoutHeat workouts={workouts} today={today} weeks={14} />
        <Facts list={[
          ...(last ? [{ key: 'last', label: 'Last workout', title: last.name, meta: formatDay(last.date, today) }] : []),
          { key: 'week', title: `${count} workout${count === 1 ? '' : 's'} this week` },
        ]} />
      </div>
    </div>
  )
}
