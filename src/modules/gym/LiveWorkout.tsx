import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { SetEntry, Workout } from '../../data/types'
import { isNewBest, lastSets, startWorkout } from '../../lib/gym'
import { Button, Panel, useToast } from '../../ui'
import { quietly, readDraft, readHeld, useWorkouts } from './drafts'
import ExercisePicker, { formatSet, useExercises } from './ExercisePicker'
import HeldSets from './Unsaved'
import './gym.css'

/** null when the text is not a number this field takes. */
function parse(text: string, decimals: number): number | null {
  const clean = text.trim().replace(',', '.')
  const shape = decimals ? /^(\d*)(\.\d{0,2})?$/ : /^\d*$/
  const n = Number(clean === '.' ? 0 : clean)
  return shape.test(clean) && n <= 1000 ? n : null
}

type NumberProps = { label: string; value: number; decimals: number; placeholder: string; onChange: (n: number) => void }

// Empty means 0. What was typed stays on screen even while it is not a valid number.
function NumberInput({ label, value, decimals, placeholder, onChange }: NumberProps) {
  const [text, setText] = useState(value ? String(value) : '')
  const bad = parse(text, decimals) === null
  return (
    <input
      className="input gym-num" type="text" inputMode="decimal" enterKeyHint="done"
      aria-label={label} aria-invalid={bad} placeholder={placeholder} value={text}
      onFocus={e => e.target.select()}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onChange={e => {
        setText(e.target.value)
        const n = parse(e.target.value, decimals)
        if (n !== null) onChange(n)
      }}
    />
  )
}

const RESTS = [60, 90, 120, 180]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Compares clock times: a phone stops intervals while the tab is in the background.
function RestTimer({ from, onSkip }: { from: number | null; onSkip: () => void }) {
  const [length, setLength] = useState(() => {
    const kept = Number(localStorage.getItem('gym-rest'))
    return RESTS.includes(kept) ? kept : 90
  })
  const [, tick] = useState(0)
  const left = from === null ? null : Math.max(0, Math.ceil((from + length * 1000 - Date.now()) / 1000))
  const over = left === 0

  useEffect(() => {
    if (from === null || over) return
    const update = () => tick(n => n + 1)
    const timer = setInterval(update, 250)
    document.addEventListener('visibilitychange', update)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update) }
  }, [from, over])
  useEffect(() => { if (over) navigator.vibrate?.([200, 100, 200]) }, [over, from])

  return (
    <div className={['gym-rest', from !== null && 'is-running', over && 'is-over'].filter(Boolean).join(' ')}>
      <div className="gym-rest-top">
        <span className="gym-rest-label" role="status" aria-label="Rest">{over ? 'Rest over' : 'Rest'}</span>
        {left !== null && <span className="gym-clock" role="timer">{clock(left)}</span>}
        {from !== null && <Button onClick={onSkip}>Skip rest</Button>}
      </div>
      <div className="gym-chips" role="group" aria-label="Rest length">
        {RESTS.map(s => (
          <button key={s} type="button" className="gym-chip" aria-pressed={s === length}
            onClick={() => { setLength(s); try { localStorage.setItem('gym-rest', String(s)) } catch { /* not remembered */ } }}>
            {s} s
          </button>
        ))}
      </div>
    </div>
  )
}

/** A running workout, or with `editing` a finished one being corrected. */
export default function LiveWorkout({ id, editing = false }: { id: string; editing?: boolean }) {
  const { data, status } = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const workouts = useWorkouts()
  const { name, failed: listFailed } = useExercises()
  const unit = data.profile.weightUnit
  // Kept while Finish saves: the saved copy has fewer sets, and the rows would shift under the person.
  const [finishing, setFinishing] = useState<Workout | null>(null)
  const workout = finishing ?? workouts.all.find(w => w.id === id)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [restFrom, setRestFrom] = useState(() => (Number(sessionStorage.getItem('gym-rest-from')) || null))
  const root = useRef<HTMLDivElement>(null)
  const home = () => navigate('/m/gym', { replace: true })

  useEffect(() => {
    // Also covers an address typed by hand, or a workout deleted or finished on another device.
    if ((!workout || (!editing && workout.endedAt !== null)) && !busy && status !== 'loading') home()
  })
  if (!workout) return null

  const rest = (from: number | null) => {
    setRestFrom(from)
    if (from === null) sessionStorage.removeItem('gym-rest-from')
    else sessionStorage.setItem('gym-rest-from', String(from))
  }

  // Read the newest copy: two taps can arrive before the screen redraws.
  const change = (sets: (old: SetEntry[]) => SetEntry[]) => {
    const now = readDraft(id) ?? workout
    setError('')
    quietly(workouts.save({ ...now, sets: sets(now.sets) }))
  }
  const setAt = (index: number, patch: Partial<SetEntry>) => change(sets => sets.map((s, i) => (i === index ? { ...s, ...patch } : s)))

  const earlier = workouts.all.filter(w => w.id !== id && w.startedAt < workout.startedAt)
  const groups = [...new Set(workout.sets.map(s => s.exerciseId))].map(exerciseId => ({
    exerciseId, rows: workout.sets.flatMap((set, index) => (set.exerciseId === exerciseId ? [{ set, index }] : [])),
  }))

  const invalid = () => {
    const bad = root.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
    bad?.focus()
    return !!bad
  }

  function toggle(index: number, row: HTMLElement) {
    const bad = row.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
    if (bad) return bad.focus()
    const done = !workout!.sets[index].done
    setAt(index, { done })
    if (done && !editing) rest(Date.now())
  }

  function addSet(exerciseId: string) {
    change(sets => {
      const last = sets.findLastIndex(s => s.exerciseId === exerciseId)
      return sets.toSpliced(last + 1, 0, { ...sets[last], done: false })
    })
  }

  function removeSet(exerciseId: string) {
    const last = workout!.sets.findLastIndex(s => s.exerciseId === exerciseId)
    if (workout!.sets[last].done && !window.confirm('Remove a ticked set?')) return
    change(sets => sets.toSpliced(sets.findLastIndex(s => s.exerciseId === exerciseId), 1))
  }

  function addExercise(exerciseId: string) {
    setPicking(false)
    const count = lastSets(earlier, exerciseId).length || 1
    const filled = startWorkout({ id: '', name: '', exercises: [{ exerciseId, sets: count }] }, earlier, new Date()).sets
    change(sets => [...sets, ...filled])
  }

  async function discard() {
    // A finished workout is deleted with Undo instead; a running one cannot be brought back, so it asks.
    if (!editing && !window.confirm('Discard this workout? Its sets will be deleted.')) return
    const saved = workout!
    setBusy(true)
    try {
      await workouts.remove(id)
    } catch {
      setBusy(false)
      return setError(`Could not ${editing ? 'delete' : 'discard'}. Check your connection and try again.`)
    }
    rest(null)
    home()
    if (editing) toast('Workout deleted', () => quietly(workouts.save(saved)))
  }

  async function finish() {
    if (invalid()) return
    const before = readDraft(id) ?? workout!
    const done = before.sets.filter(s => s.done)
    const left = before.sets.length - done.length
    if (!done.length) {
      if (!window.confirm('No sets are ticked. Delete this workout?')) return
      setBusy(true)
      try { await workouts.remove(id) } catch {
        setBusy(false)
        return setError('Could not delete. Check your connection and try again.')
      }
    } else {
      if (left && !window.confirm(`${left} ${left === 1 ? 'set is' : 'sets are'} not ticked and will be left out. Finish?`)) return
      setBusy(true)
      setFinishing(before)
      try {
        await workouts.save({ ...before, endedAt: before.endedAt ?? Date.now(), sets: done })
      } catch {
        workouts.revert(before)
        setFinishing(null)
        setBusy(false)
        return setError('Could not finish. Your sets are kept here. Try again.')
      }
      toast(readHeld(id) ? 'Some sets are waiting for you on the gym page' : editing ? 'Workout updated' : 'Workout saved')
    }
    rest(null)
    home()
  }

  const unsaved = workouts.unsaved.includes(id)

  return (
    <div className="gym-page gym-live" ref={root}>
      <header className="gym-head">
        <Button onClick={() => navigate('/m/gym')}>Back to gym</Button>
        <Button variant="solid" onClick={finish} disabled={busy}>{editing ? 'Done' : 'Finish'}</Button>
      </header>
      <h1>{workout.name}</h1>
      <div role="status" className="gym-save">
        {unsaved ? (
          <>
            <span><strong>Not saved yet</strong> <span className="gym-dim">Kept on this device.</span></span>
            <Button onClick={() => quietly(workouts.retry(id))}>Retry</Button>
          </>
        ) : workouts.saving(id) && <span className="gym-dim">Saving…</span>}
      </div>
      {workouts.held.filter(h => h.w.id === id).map(h => <HeldSets key={id} held={h} workouts={workouts} name={name} />)}
      {error && <p className="gym-error" role="alert">{error}</p>}
      {listFailed && <p className="gym-error" role="alert">Could not load the exercise list. Reload the page to try again.</p>}

      <fieldset className="gym-frozen" disabled={busy}>
        {groups.map(({ exerciseId, rows }) => {
          const title = name(exerciseId)
          const last = lastSets(earlier, exerciseId)
          const reps = data.routines.find(r => r.id === workout.routineId)?.exercises.find(x => x.exerciseId === exerciseId)?.reps
          return (
            <Panel key={exerciseId} title={title}>
              <p className="gym-dim">{last.length ? `Last time: ${last.map(s => formatSet(s, unit)).join(', ')}` : 'First time'}{reps && ` · Plan: ${reps} reps`.replace(/([a-z]) reps$/i, '$1')}</p>
              <div className="gym-set gym-cols" aria-hidden="true"><span>Set</span><span>{unit}</span><span>Reps</span><span>Done</span></div>
              <ol className="gym-list">
                {rows.map(({ set, index }, n) => {
                  const label = `${title} set ${n + 1}`
                  // Earlier ticked sets of this workout count as history, so equal sets do not both claim it.
                  const best = !editing && isNewBest(set, [...earlier, { ...workout, endedAt: 0, sets: workout.sets.slice(0, index) }])
                  return (
                    <li key={n} className={`gym-set ${set.done ? 'is-done' : ''}`}>
                      <span className="gym-n">{n + 1}</span>
                      <NumberInput label={`${label} weight`} value={set.weight} decimals={2} placeholder="Bodyweight" onChange={weight => setAt(index, { weight })} />
                      <NumberInput label={`${label} reps`} value={set.reps} decimals={0} placeholder="0" onChange={reps => setAt(index, { reps })} />
                      <input type="checkbox" className="gym-tick" aria-label={`${label} done`} checked={set.done}
                        onChange={e => toggle(index, e.currentTarget.parentElement!)} />
                      {best && <span className="gym-best">New best</span>}
                    </li>
                  )
                })}
              </ol>
              <div className="gym-actions">
                <Button aria-label={`Remove set from ${title}`} onClick={() => removeSet(exerciseId)}>Remove set</Button>
                <Button aria-label={`Add set to ${title}`} onClick={() => addSet(exerciseId)}>Add set</Button>
              </div>
            </Panel>
          )
        })}

      </fieldset>

      <Button onClick={() => setPicking(true)} disabled={busy}>Add exercise</Button>
      <Button variant="danger" onClick={discard} disabled={busy}>{editing ? 'Delete workout' : 'Discard workout'}</Button>
      {!editing && <RestTimer from={restFrom} onSkip={() => rest(null)} />}
      {picking && <ExercisePicker workouts={workouts.all} onPick={addExercise} onClose={() => setPicking(false)} />}
    </div>
  )
}
