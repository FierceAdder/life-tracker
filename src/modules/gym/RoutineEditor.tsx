import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useStore } from '../../data/StoreContext'
import { newId, type Routine, type Workout } from '../../data/types'
import { Button, Field, Sheet, useToast } from '../../ui'
import { focusFirstInvalid } from '../college/parts'
import ExercisePicker, { useExercises } from './ExercisePicker'
import './gym.css'

type Props = { routine: Routine | null; workouts: Workout[]; onClose: () => void }

export default function RoutineEditor({ routine, workouts, onClose }: Props) {
  const store = useStore()
  const toast = useToast()
  const { name: exerciseName } = useExercises()
  const [initial] = useState<Routine>(() => routine ?? { id: newId(), name: '', exercises: [] })
  const [form, setForm] = useState(initial)
  const [picking, setPicking] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; exercises?: string }>({})
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)

  const close = () => {
    if (JSON.stringify(form) === JSON.stringify(initial) || window.confirm('Discard your changes?')) onClose()
  }
  const change = (index: number, patch: { sets?: number; reps?: string }) =>
    setForm(f => ({ ...f, exercises: f.exercises.map((e, i) => (i === index ? { ...e, ...patch } : e)) }))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const el = e.currentTarget
    const found = {
      name: form.name.trim() ? undefined : 'Add a name',
      exercises: form.exercises.length ? undefined : 'Add at least one exercise',
    }
    flushSync(() => setErrors(found))
    if (found.name || found.exercises) return focusFirstInvalid(el)
    if (busy) return
    setBusy(true)
    try {
      await store.save('routines', { ...form, name: form.name.trim() })
      onClose()
    } catch {
      setBusy(false)
      setFailed('Could not save. Check your connection and try again.')
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await store.remove('routines', initial.id)
    } catch {
      setBusy(false)
      return setFailed('Could not delete. Check your connection and try again.')
    }
    onClose()
    toast(`Deleted ${initial.name}`, () => {
      store.save('routines', initial).catch(() => toast('Could not bring it back. Check your connection.'))
    })
  }

  return (
    <>
      <Sheet open onClose={close} title={routine ? 'Edit routine' : 'New routine'}>
        <form className="gym-picker" onSubmit={submit} noValidate>
          <Field label="Name" autoFocus={!routine} value={form.name} error={errors.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <ul className="gym-list">
            {form.exercises.map((x, i) => {
              const title = exerciseName(x.exerciseId)
              return (
                <li key={i} className="gym-plan">
                  <span className="gym-plan-name">{title}</span>
                  <span className="gym-stepper">
                    <Button type="button" aria-label={`Fewer sets of ${title}`} disabled={x.sets <= 1} onClick={() => change(i, { sets: x.sets - 1 })}>−</Button>
                    <span>{x.sets} {x.sets === 1 ? 'set' : 'sets'}</span>
                    <Button type="button" aria-label={`More sets of ${title}`} disabled={x.sets >= 20} onClick={() => change(i, { sets: x.sets + 1 })}>+</Button>
                  </span>
                  <input className="input gym-reps" placeholder="Reps" aria-label={`Reps of ${title}`} maxLength={20} value={x.reps ?? ''} onChange={e => change(i, { reps: e.target.value })} />
                  <Button type="button" aria-label={`Remove ${title}`}
                    onClick={() => setForm(f => ({ ...f, exercises: f.exercises.filter((_, j) => j !== i) }))}>Remove</Button>
                </li>
              )
            })}
          </ul>
          {errors.exercises && <p className="field-error" id="routine-exercises-error">{errors.exercises}</p>}
          <Button type="button" aria-invalid={errors.exercises ? true : undefined} aria-describedby={errors.exercises ? 'routine-exercises-error' : undefined}
            onClick={() => setPicking(true)}>Add exercise</Button>
          {failed && <p className="field-error" role="alert">{failed}</p>}
          <div className="gym-actions">
            {routine && <Button type="button" variant="danger" onClick={remove} disabled={busy}>Delete routine</Button>}
            <Button type="submit" variant="solid" disabled={busy}>Save routine</Button>
          </div>
        </form>
      </Sheet>
      {picking && (
        <ExercisePicker workouts={workouts} onClose={() => setPicking(false)} onPick={exerciseId => {
          setPicking(false)
          // An exercise appears once: a workout groups its sets by exercise.
          setForm(f => (f.exercises.some(x => x.exerciseId === exerciseId) ? f
            : { ...f, exercises: [...f.exercises, { exerciseId, sets: 3 }] }))
        }} />
      )}
    </>
  )
}
