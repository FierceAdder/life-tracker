import { useDeferredValue, useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { useStore } from '../../data/StoreContext'
import { newId, type Exercise, type SetEntry, type Workout } from '../../data/types'
import { Button, Field, Sheet } from '../../ui'
import './gym.css'

// Loaded on first use of the gym, so the list is not part of the app's first load.
let cache: Exercise[] | null = null

export function useExercises() {
  const custom = useStore().data.profile.customExercises
  const [builtIn, setBuiltIn] = useState(cache)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (cache) return
    let on = true
    import('./exercises.json').then(
      m => { cache = m.default; if (on) setBuiltIn(cache) },
      () => { if (on) setFailed(true) },
    )
    return () => { on = false }
  }, [])
  return useMemo(() => {
    const all = [...custom, ...(builtIn ?? [])]
    const names = new Map(all.map(e => [e.id, e.name]))
    const loading = !builtIn && !failed
    // Without the list an id cannot be called unknown, so show it as it is.
    const name = (id: string) => names.get(id) ?? (builtIn ? 'Unknown exercise' : failed ? id.replaceAll('_', ' ') : 'Loading…')
    return { all, name, loading, failed }
  }, [custom, builtIn, failed])
}

export function formatSet(set: Pick<SetEntry, 'weight' | 'reps'>, unit: string): string {
  return `${set.weight ? `${set.weight} ${unit}` : 'Bodyweight'} x ${set.reps}`
}

/** Exercise ids, the most recently used first. */
export function recentIds(workouts: Workout[]): string[] {
  return [...new Set([...workouts].sort((a, b) => b.startedAt - a.startedAt).flatMap(w => w.sets.map(s => s.exerciseId)))]
}

const SHOWN = 40 // shortcut: a capped list instead of a virtual one; typing narrows it.

type Props = { workouts: Workout[]; onPick: (id: string) => void; onClose: () => void }

export default function ExercisePicker({ workouts, onPick, onClose }: Props) {
  const { all, loading, failed } = useExercises()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const words = useDeferredValue(query).toLowerCase().split(/\s+/).filter(Boolean)
  const ordered = useMemo(() => {
    const rank = new Map(recentIds(workouts).map((id, i) => [id, i]))
    return all
      .map(e => ({ ...e, text: `${e.name} ${e.muscles.join(' ')}`.toLowerCase() }))
      .sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0)
  }, [all, workouts])
  const found = ordered.filter(e => words.every(w => e.text.includes(w)))

  return (
    <Sheet open ask={adding} onClose={onClose} title={adding ? 'Your own exercise' : 'Add exercise'}>
      {adding ? (
        <OwnExercise all={all} initial={query.trim()} onSaved={onPick} onBack={() => setAdding(false)} />
      ) : (
        <div className="gym-picker">
          <input type="search" className="input" autoFocus aria-label="Search by name or muscle"
            placeholder="Search by name or muscle" value={query} onChange={e => setQuery(e.target.value)} />
          <Button onClick={() => setAdding(true)} disabled={loading}>Add your own exercise</Button>
          {loading && <p className="gym-dim">Loading exercises…</p>}
          {failed && <p role="alert">Could not load the exercise list. Check your connection and reload the page.</p>}
          {!loading && !found.length && <p className="gym-dim">Nothing matches. You can add it as your own.</p>}
          <ul className="gym-list" aria-label="Exercises">
            {found.slice(0, SHOWN).map(e => (
              <li key={e.id}>
                <button type="button" className="gym-pick" onClick={() => onPick(e.id)}>
                  <span>{e.name}</span>
                  <span className="gym-dim">{e.muscles.join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
          {found.length > SHOWN && <p className="gym-dim">{found.length - SHOWN} more. Type to narrow the list.</p>}
        </div>
      )}
    </Sheet>
  )
}

function OwnExercise({ all, initial, onSaved, onBack }: { all: Exercise[]; initial: string; onSaved: (id: string) => void; onBack: () => void }) {
  const store = useStore()
  const muscleId = useId()
  const [name, setName] = useState(initial)
  const [muscle, setMuscle] = useState('')
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const muscles = [...new Set(all.flatMap(e => e.muscles))].sort()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ')
    const taken = all.some(x => x.name.toLowerCase() === clean.toLowerCase())
    setError(!clean ? 'Add a name' : taken ? 'You already have an exercise with this name' : '')
    if (!clean || taken || busy) return
    const exercise = { id: newId(), name: clean, muscles: muscle ? [muscle] : [] }
    setBusy(true)
    try {
      await store.saveProfile({ customExercises: [...store.data.profile.customExercises, exercise] })
      onSaved(exercise.id)
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return (
    <form className="gym-picker" onSubmit={submit} noValidate>
      <Field label="Name" autoFocus value={name} error={error} onChange={e => setName(e.target.value)} />
      <div className="field">
        <label htmlFor={muscleId}>Muscle (optional)</label>
        <select id={muscleId} className="input" value={muscle} onChange={e => setMuscle(e.target.value)}>
          <option value="">None</option>
          {muscles.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      {failed && <p className="field-error" role="alert">Could not save. Check your connection and try again.</p>}
      <div className="gym-actions">
        <Button type="button" onClick={onBack}>Back to search</Button>
        <Button type="submit" variant="solid" disabled={busy}>Save exercise</Button>
      </div>
    </form>
  )
}
