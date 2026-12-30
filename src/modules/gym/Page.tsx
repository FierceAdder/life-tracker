import { lazy, Suspense, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useNow } from '../../app/Dashboard/useNow'
import { useStore } from '../../data/StoreContext'
import type { Routine, Workout } from '../../data/types'
import { addDays, formatDay, toDateStr, weekday } from '../../lib/dates'
import { bestSet, isNewBest, lastSets, nextPlanned, weeklySets } from '../../lib/gym'
import { Button, Panel, Row, useToast } from '../../ui'
import { quietly, useWorkouts } from './drafts'
import ExerciseHistory from './ExerciseHistory'
import { formatSet, recentIds, useExercises } from './ExercisePicker'
import LiveWorkout from './LiveWorkout'
import { planLine, PlanOrder, PlanSheet, PlanWeek } from './Plan'
import PlanImport from './PlanImport'
import RoutineEditor from './RoutineEditor'
import HeldSets from './Unsaved'
import { useStart } from './usePlan'
import WorkoutHeat from './WorkoutHeat'
import './gym.css'

// The outlines and the 3D figure are only fetched where they are shown.
const Muscles = lazy(() => import('./Muscles'))

export default function GymPage() {
  const [params] = useSearchParams()
  const workouts = useWorkouts()
  const live = params.get('live')
  const edit = params.get('edit')
  const exercise = params.get('exercise')
  if (live) return <LiveWorkout key={live} id={live} />
  if (edit) return <LiveWorkout key={edit} id={edit} editing />
  if (params.get('import')) return <PlanImport />
  if (exercise) return <ExerciseHistory id={exercise} workouts={workouts.all} />
  return <Home />
}

// How each exercise's best set in a workout stands against the time before.
function results(w: Workout, all: Workout[], unit: string) {
  const earlier = all.filter(x => x.id !== w.id && x.startedAt < w.startedAt)
  return [...new Set(w.sets.map(s => s.exerciseId))].flatMap(exerciseId => {
    const best = bestSet([w], exerciseId)
    if (!best) return []
    const before = { ...w, sets: lastSets(earlier, exerciseId) }
    const old = bestSet([before], exerciseId)
    const change = !old ? 'first time'
      : best.weight === old.weight && best.reps === old.reps ? 'same as before'
      : `${isNewBest(best, [before]) ? 'up' : 'down'} from ${formatSet(old, unit)}`
    return [{ exerciseId, best, change }]
  })
}

function Home() {
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const workouts = useWorkouts()
  const [params, setParams] = useSearchParams()
  const start = useStart()
  const { name, failed } = useExercises()
  const [routine, setRoutine] = useState<Routine | 'new' | null>(null)
  const [all, setAll] = useState(false)
  const { routines, profile } = store.data
  const unit = profile.weightUnit
  const plan = profile.gymPlan
  const today = toDateStr(useNow())

  const current = workouts.all.filter(w => w.endedAt === null).sort((a, b) => b.startedAt - a.startedAt)[0]
  const finished = workouts.all.filter(w => w.endedAt !== null).sort((a, b) => b.startedAt - a.startedAt)
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const trained = week.filter(d => finished.some(w => w.date === d))
  const weeks = weeklySets(workouts.all, today, 8)
  const most = Math.max(1, ...weeks.map(w => w.sets))

  const planning = params.has('plan')
  const next = nextPlanned(plan, routines, workouts.all, today)
  const due = next && (next.date === null || next.date === today) ? next.routine : null
  // What is due comes first and stands out; without a plan every routine does.
  const starts = [...routines].sort((a, b) => Number(b.id === due?.id) - Number(a.id === due?.id))

  return (
    <div className="gym-page">
      <h1>Gym</h1>
      {failed && <p className="gym-error" role="alert">Could not load the exercise list. Reload the page to try again.</p>}
      {workouts.held.map(h => <HeldSets key={h.w.id} held={h} workouts={workouts} name={name} />)}
      {workouts.unsaved.length > 0 && (
        <div className="gym-save" role="status">
          <span><strong>Not saved yet</strong> <span className="gym-dim">Kept on this device.</span></span>
          <Button onClick={() => workouts.unsaved.forEach(id => quietly(workouts.retry(id)))}>Retry</Button>
        </div>
      )}

      <div className="cols">
      <div className="cols-main">
      {current ? (
        <Panel title="Workout in progress">
          <p>{current.name}</p>
          <p className="gym-dim">{current.sets.filter(s => s.done).length} of {current.sets.length} sets done, started {formatDay(current.date, today).replace(/^(Today|Yesterday)$/, d => d.toLowerCase())}</p>
          <Button variant="solid" className="gym-big" onClick={() => navigate(`/m/gym?live=${current.id}`)}>Continue</Button>
        </Panel>
      ) : (
        <Panel title="Start a workout">
          <div className="gym-starts">
            {starts.map(r => (
              <Button key={r.id} variant={!due || r.id === due.id ? 'solid' : 'quiet'} className="gym-big" onClick={() => start(r)}>Start {r.name}</Button>
            ))}
            <Button className="gym-big" onClick={() => start(null)}>Start empty</Button>
          </div>
        </Panel>
      )}

      <Panel title="Muscles worked">
        <Suspense fallback={<div className="body-panel" />}><Muscles workouts={workouts.all} today={today} /></Suspense>
      </Panel>

      <Panel title="Recent workouts">
        {!finished.length && <p className="gym-dim">Finished workouts show up here.</p>}
        <ul className="gym-list">
          {finished.slice(0, all ? undefined : 3).map(w => (
            <li key={w.id} className="gym-recent">
              <div className="gym-recent-head">
                <h3>{w.name} <span className="gym-dim">{formatDay(w.date, today)}</span></h3>
                <Button aria-label={`Edit ${w.name}, ${formatDay(w.date, today)}`} onClick={() => navigate(`/m/gym?edit=${w.id}`)}>Edit</Button>
              </div>
              <dl>
                {results(w, workouts.all, unit).map(r => (
                  <div key={r.exerciseId}>
                    <dt>{name(r.exerciseId)}</dt>
                    <dd><strong>{formatSet(r.best, unit)}</strong> <span className="gym-dim">{r.change}</span></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        {finished.length > 3 && <Button onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${finished.length}`}</Button>}
      </Panel>
      </div>

      <div className="cols-side">
      <Panel title="This week" action={<Button onClick={() => setParams({ plan: '1' })}>{plan ? 'Edit plan' : 'Set up a plan'}</Button>}>
        {plan && <p>{planLine(plan, routines, workouts.all, today) || 'Nothing is planned. Edit the plan to pick your days.'}</p>}
        <PlanWeek workouts={workouts.all} today={today} />
        <PlanOrder workouts={workouts.all} today={today} />
        <p className="gym-dim">Trained {trained.length} {trained.length === 1 ? 'day' : 'days'} this week</p>
      </Panel>

      <Panel title="Half a year"><WorkoutHeat workouts={workouts.all} today={today} weeks={26} /></Panel>

      {finished.length > 0 && (
        <Panel title="Sets per week">
          <ol className="gym-weeks">
            {weeks.map((w, i) => (
              <li key={w.from}>
                <span aria-hidden="true">{w.sets || ''}</span>
                <i aria-hidden="true" style={{ height: `${(w.sets / most) * 6}rem` }} />
                <span aria-hidden="true">{i === 7 ? 'Now' : new Date(`${w.from}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                <span className="sr-only">{`Week of ${formatDay(w.from, today)}: ${w.sets} sets in ${w.workouts} workouts`}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <Panel title="Routines" action={<div className="gym-splits"><Button onClick={() => navigate('/m/gym?import=1')}>Import</Button><Button onClick={() => setRoutine('new')}>New routine</Button></div>}>
        {!routines.length && <p className="gym-dim">A routine is a list of exercises you can start in one tap.</p>}
        <ul className="gym-list">
          {routines.map(r => (
            <li key={r.id}>
              <Row title={r.name} meta={r.exercises.map(x => `${name(x.exerciseId)} (${x.sets}${x.reps ? ` x ${x.reps}` : ''})`).join(', ')} onOpen={() => setRoutine(r)} />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Exercise history">
        {!finished.length && <p className="gym-dim">Each exercise you finish gets its own history.</p>}
        <ul className="gym-list">
          {recentIds(finished).filter(id => bestSet(finished, id)).map(id => (
            <li key={id}>
              <Row title={name(id)} meta={`Best ${formatSet(bestSet(finished, id)!, unit)}`} onOpen={() => navigate(`/m/gym?exercise=${encodeURIComponent(id)}`)} />
            </li>
          ))}
        </ul>
      </Panel>

      <fieldset className="gym-units">
        <legend>Weight unit</legend>
        {(['kg', 'lb'] as const).map(u => (
          <label key={u}>
            <input type="radio" name="gym-unit" checked={unit === u}
              onChange={() => { store.saveProfile({ weightUnit: u }).catch(() => toast('Could not save the unit. Check your connection.')) }} />
            <span>{u}</span>
          </label>
        ))}
        <p className="gym-dim">Changes the label only. Your numbers stay the same.</p>
      </fieldset>
      </div>
      </div>

      {planning && <PlanSheet onClose={() => setParams({}, { replace: true })} />}
      {routine && <RoutineEditor routine={routine === 'new' ? null : routine} workouts={workouts.all} onClose={() => setRoutine(null)} />}
    </div>
  )
}
