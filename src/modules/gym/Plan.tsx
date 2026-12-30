import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { DateStr, GymPlan, Routine, Workout } from '../../data/types'
import { addDays, formatDay, weekday } from '../../lib/dates'
import { nextPlanned, plannedOn } from '../../lib/gym'
import { Button, Sheet, useToast } from '../../ui'
import { useExercises } from './ExercisePicker'
import { planRows } from './planRows'
import { SPLITS } from './splits'
import { useSavePlan } from './usePlan'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const EMPTY: GymPlan = { kind: 'week', week: Array(7).fill(null), order: [] }

/** "Push today", "Rest today, Legs on Friday" or "Legs is next". Empty without a plan. */
export function planLine(plan: GymPlan | null, routines: Routine[], workouts: Workout[], today: DateStr): string {
  const next = nextPlanned(plan, routines, workouts, today)
  if (!plan || !next) return ''
  if (!next.date) return `${next.routine.name} is next`
  if (next.date === today) return `${next.routine.name} today`
  const day = formatDay(next.date, today)
  const when = day === 'Tomorrow' ? 'tomorrow' : `on ${DAYS[weekday(next.date)]}`
  return `${plannedOn(plan, routines, today) ? 'Done for today' : 'Rest today'}, ${next.routine.name} ${when}`
}

/** Monday to Sunday: what is planned and what was trained. */
export function PlanWeek({ workouts, today }: { workouts: Workout[]; today: DateStr }) {
  const { routines, profile } = useStore().data
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const planned = profile.gymPlan?.kind === 'week'
  return (
    <ul className={planned ? 'gym-week is-planned' : 'gym-week'}>
      {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map(d => {
        const done = workouts.filter(w => w.endedAt !== null && w.date === d)
        const plan = plannedOn(profile.gymPlan, routines, d)
        const says = done.length ? `trained${planned ? `, ${done[0].name}` : ''}` : plan ? `${plan.name} planned` : planned ? 'rest' : 'no workout'
        return (
          <li key={d} className={[done.length && 'is-trained', d === today && 'is-today'].filter(Boolean).join(' ')}>
            <span aria-hidden="true">{DAYS[weekday(d)].slice(0, 3)}</span>
            {planned && <span aria-hidden="true" className="gym-week-name">{done[0]?.name ?? plan?.name ?? 'Rest'}</span>}
            <span className="sr-only">{`${formatDay(d, today)}: ${says}`}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** For a plan without weekdays: the round, with what comes next marked. */
export function PlanOrder({ workouts, today }: { workouts: Workout[]; today: DateStr }) {
  const { routines, profile } = useStore().data
  if (profile.gymPlan?.kind !== 'order') return null
  const next = nextPlanned(profile.gymPlan, routines, workouts, today)?.routine.id
  return (
    <ol className="gym-order" aria-label="Your plan, in order">
      {profile.gymPlan.order.flatMap(id => routines.find(r => r.id === id) ?? []).map(r => (
        <li key={r.id} aria-current={r.id === next ? 'step' : undefined}>{r.name}{r.id === next && <span className="gym-dim"> Next</span>}</li>
      ))}
    </ol>
  )
}

export function PlanSheet({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const save = useSavePlan()
  const { name } = useExercises()
  const { routines: saved, profile } = store.data
  const [initial] = useState<GymPlan>(() => profile.gymPlan ?? { ...EMPTY, order: saved.map(r => r.id) })
  const [plan, setPlan] = useState(initial)
  const [made, setMade] = useState<Routine[]>([]) // from a ready-made split, not saved yet
  const [split, setSplit] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const all = [...saved, ...made]
  const order = plan.order.filter(id => all.some(r => r.id === id))
  const used = plan.kind === 'week' ? plan.week : order
  const adds = made.filter(r => used.includes(r.id))

  const close = () => {
    if (JSON.stringify(plan) === JSON.stringify(initial) || window.confirm('Discard your changes?')) onClose()
  }

  function choose(s: (typeof SPLITS)[number]) {
    const rows = planRows(s.days, [], saved)
    setSplit(s.name)
    // A routine you already have under that name stays as you made it.
    setMade(rows.routines.filter(r => !saved.some(x => x.id === r.id)))
    setPlan({ ...rows.plan, kind: plan.kind })
  }

  const move = (i: number, by: number) => {
    const next = [...order]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    setPlan({ ...plan, order: next })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await save({ routines: adds }, used.some(Boolean) ? { ...plan, order } : null)
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  async function clear() {
    setBusy(true)
    try {
      await save({}, null)
    } catch {
      setBusy(false)
      return setFailed(true)
    }
    onClose()
    toast('Plan removed. Your routines are still here.', () => { save({}, initial).catch(() => toast('Could not undo. Check your connection.')) })
  }

  return (
    <Sheet open onClose={close} title="Your workout plan">
      <form className="gym-picker" onSubmit={submit}>
        <Button type="button" onClick={() => navigate('/m/gym?import=1')}>Import from a document</Button>
        <div>
          <p className="gym-dim">Or start from a common split</p>
          <div className="gym-splits" role="group" aria-label="Common splits">
            {SPLITS.map(s => (
              <Button key={s.name} type="button" aria-pressed={split === s.name} onClick={() => choose(s)}>{s.name} <small>{s.about}</small></Button>
            ))}
          </div>
        </div>
        <div className="gym-splits" role="group" aria-label="How the plan runs">
          <Button type="button" aria-pressed={plan.kind === 'week'} onClick={() => setPlan({ ...plan, kind: 'week' })}>On set weekdays</Button>
          <Button type="button" aria-pressed={plan.kind === 'order'} onClick={() => setPlan({ ...plan, kind: 'order' })}>In order, any day</Button>
        </div>

        {!all.length && <p>Pick a split above, or make a routine first.</p>}
        {all.length > 0 && plan.kind === 'week' && (
          <div className="gym-days">
            {[1, 2, 3, 4, 5, 6, 0].map(d => (
              <label key={d}>
                <span>{DAYS[d]}</span>
                <select className="input" value={all.some(r => r.id === plan.week[d]) ? plan.week[d]! : ''}
                  onChange={e => setPlan({ ...plan, week: plan.week.map((id, i) => (i === d ? e.target.value || null : id)) })}>
                  <option value="">Rest</option>
                  {all.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}
        {all.length > 0 && plan.kind === 'order' && (
          <>
            <p className="gym-dim">After each workout the next one on this list comes up, whichever day it is.</p>
            <ol className="gym-list">
              {order.map((id, i) => {
                const title = all.find(r => r.id === id)!.name
                return (
                  <li key={id} className="gym-turn">
                    <span>{title}</span>
                    <Button type="button" aria-label={`Move ${title} up`} disabled={i === 0} onClick={() => move(i, -1)}>Up</Button>
                    <Button type="button" aria-label={`Move ${title} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>Down</Button>
                    <Button type="button" aria-label={`Take ${title} out`} onClick={() => setPlan({ ...plan, order: order.filter(x => x !== id) })}>Remove</Button>
                  </li>
                )
              })}
            </ol>
            <div className="gym-splits">
              {all.filter(r => !order.includes(r.id)).map(r => (
                <Button key={r.id} type="button" onClick={() => setPlan({ ...plan, order: [...order, r.id] })}>Add {r.name}</Button>
              ))}
            </div>
          </>
        )}
        {adds.length > 0 && (
          <details className="gym-adds">
            <summary>Adds {adds.length === 1 ? 'a routine' : `${adds.length} routines`} you can edit: {adds.map(r => r.name).join(', ')}</summary>
            {adds.map(r => <p key={r.id} className="gym-dim"><strong>{r.name}:</strong> {r.exercises.map(x => `${name(x.exerciseId)} ${x.sets} x ${x.reps}`).join(', ')}</p>)}
          </details>
        )}
        {failed && <p className="field-error" role="alert">Could not save. Check your connection and try again.</p>}
        <div className="gym-actions">
          {profile.gymPlan && <Button type="button" variant="danger" disabled={busy} onClick={() => void clear()}>Remove plan</Button>}
          <Button type="submit" variant="solid" disabled={busy}>Save plan</Button>
        </div>
      </form>
    </Sheet>
  )
}
