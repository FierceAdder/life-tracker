// Read a workout plan from a document, check it, save it. Nothing is saved before Save.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { newId } from '../../data/types'
import { Button, Field, Icon, Panel, useToast } from '../../ui'
import { useUnsaved } from '../shared/useUnsaved'
import { useWorkouts } from './drafts'
import ExercisePicker, { useExercises } from './ExercisePicker'
import { planRows, type PlanDay, type PlanExercise, type PlanResult } from './planRows'
import { useSavePlan } from './usePlan'
import '../../features/timetable/timetable.css'
import './gym.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MAX_BYTES = 5 * 1024 * 1024
const ERRORS: Record<string, string> = {
  not_plan: "We couldn't find a workout plan in that. Try a clearer copy, or paste the text.",
  unsupported: 'Use a PDF, Word (.docx), text file, JPG, PNG, WebP or HEIC. For a spreadsheet, copy the cells and paste them below.',
  too_large: 'That file is over 5 MB. Try a smaller one, or paste the text.',
  unavailable: 'Reading plans is not available. Check that Claude Code is installed and signed in, or pick a common split instead.',
  failed: "Couldn't read that. Try again, or paste the text.",
}
type Exercise = PlanExercise & { key: string }
type Day = Omit<PlanDay, 'exercises'> & { key: string; exercises: Exercise[] }

export default function PlanImport() {
  const { data } = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const save = useSavePlan()
  const workouts = useWorkouts()
  const { all, name } = useExercises()
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [pasted, setPasted] = useState('')
  const [days, setDays] = useState<Day[] | null>(null)
  useUnsaved(!!days)
  const [asPlan, setAsPlan] = useState(true)
  const [picking, setPicking] = useState<{ day: string; key: string | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  // Kept after a failed save, so that trying again sends the same rows with the same ids.
  const pending = useRef<{ from: string; rows: ReturnType<typeof planRows> } | null>(null)
  // The reader runs on the laptop only, so from a phone over Wi-Fi the file is not even sent.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  useEffect(() => () => request.current?.abort(), [])

  async function read(file: Blob) {
    if (file.size > MAX_BYTES) return setError(ERRORS.too_large)
    const controller = new AbortController()
    request.current = controller
    setError('')
    setReading(true)
    let answer: PlanResult | { error: string }
    try {
      const res = await fetch('/api/workout-plan', { method: 'POST', body: file, signal: controller.signal })
      answer = await res.json().catch(() => ({ error: 'unavailable' }))
    } catch {
      answer = { error: 'failed' }
    }
    if (controller.signal.aborted) return
    setReading(false)
    if ('error' in answer) return setError(ERRORS[answer.error] ?? ERRORS.failed)
    setDays(answer.days.map(d => ({ ...d, key: newId(), exercises: d.exercises.map(x => ({ ...x, key: newId() })) })))
  }

  if (reading) {
    return (
      <div className="gym-page">
        <h1>Import a plan</h1>
        <Panel title="Reading your plan">
          <p role="status">This can take up to a minute.</p>
          <progress className="tt-progress" aria-label="Reading" />
          <div className="tt-actions"><Button onClick={() => { request.current?.abort(); setReading(false) }}>Cancel</Button></div>
        </Panel>
      </div>
    )
  }

  if (!days) {
    return (
      <div className="gym-page">
        <Link className="gym-back" to="/m/gym">Back to gym</Link>
        <h1>Import a plan</h1>
        {local ? (
          <div className="gym-import">
            <Panel title="From a document">
              <p className="tt-note">A PDF, Word file, text file, photo or screenshot. You check every exercise before anything is saved. The file is sent to Claude through your own login and is not kept.</p>
              <label className="tt-file">
                <span>Workout plan</span>
                <input type="file" className="input" accept=".pdf,.docx,.txt,.md,.csv,.jpg,.jpeg,.png,.webp,.heic,.heif"
                  onChange={e => { const file = e.target.files?.[0]; if (file) void read(file) }} />
              </label>
              {error && <p className="tt-error" role="alert">{error}</p>}
            </Panel>
            <Panel title="Or paste it">
              <label className="tt-file">
                <span>From a message, a website or a spreadsheet</span>
                <textarea className="input" rows={8} value={pasted} onChange={e => setPasted(e.target.value)}
                  placeholder={'Monday, push\nBench press 3 x 8-12\nShoulder press 3 x 10'} />
              </label>
              <div className="tt-actions"><Button variant="solid" disabled={!pasted.trim()} onClick={() => void read(new Blob([pasted]))}>Read it</Button></div>
            </Panel>
          </div>
        ) : <Panel><p>Reading a plan works on the laptop for now.</p></Panel>}
      </div>
    )
  }

  const setDay = (key: string, patch: Partial<Day>) => setDays(days.map(d => (d.key === key ? { ...d, ...patch } : d)))
  const setExercise = (d: Day, key: string, patch: Partial<Exercise>) =>
    setDay(d.key, { exercises: d.exercises.map(x => (x.key === key ? { ...x, ...patch } : x)) })
  const replaced = days.filter(d => data.routines.some(r => r.name.trim().toLowerCase() === d.name.trim().toLowerCase()))
  const names = days.map(d => d.name.trim().toLowerCase())
  const blocked = !days.length ? 'Nothing is left to save.'
    : names.some(n => !n) ? 'Every workout needs a name.'
    : new Set(names).size < names.length ? 'Two workouts have the same name.'
    : days.some(d => !d.exercises.length) ? 'Remove workouts that have no exercises.'
    : ''

  async function confirm(days: Day[]) {
    setSaving(true)
    setFailed(false)
    const from = JSON.stringify(days)
    if (pending.current?.from !== from) pending.current = { from, rows: planRows(days, all, data.routines) }
    const { rows } = pending.current
    try {
      await save(rows, asPlan ? rows.plan : data.profile.gymPlan)
      toast(`Saved ${days.length} ${days.length === 1 ? 'routine' : 'routines'}`)
      navigate('/m/gym', { replace: true })
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <div className="gym-page">
      <h1>Check your plan</h1>
      <div className="gym-import">
        {days.map(d => (
          <Panel key={d.key}>
            <div className="gym-import-head">
              <Field label="Workout" value={d.name} maxLength={40} onChange={e => setDay(d.key, { name: e.target.value })} />
              <Button aria-label={`Remove ${d.name}`} onClick={() => setDays(days.filter(x => x.key !== d.key))}>Remove</Button>
            </div>
            <div className="gym-on" role="group" aria-label={`Days for ${d.name}`}>
              {[1, 2, 3, 4, 5, 6, 0].map(n => (
                <Button key={n} aria-label={DAYS[n]} aria-pressed={d.weekdays.includes(n)}
                  // One workout a day: picking a day here takes it from another workout.
                  onClick={() => setDays(days.map(x => (x.key === d.key
                    ? { ...x, weekdays: x.weekdays.includes(n) ? x.weekdays.filter(w => w !== n) : [...x.weekdays, n] }
                    : { ...x, weekdays: x.weekdays.filter(w => w !== n) })))}>{DAYS[n].slice(0, 2)}</Button>
              ))}
            </div>
            <ul className="gym-list">
              {d.exercises.map(x => {
                const title = x.exerciseId ? name(x.exerciseId) : x.written
                return (
                  <li key={x.key} className="gym-found">
                    <div>
                      <span>{title}</span>
                      {x.exerciseId
                        ? title.toLowerCase() !== x.written.toLowerCase() && x.written && <small>Written as “{x.written}”</small>
                        : <small>Not in the list, so it is added as your own{x.muscle && `, ${x.muscle}`}</small>}
                    </div>
                    <label><span>Sets</span>
                      <input className="input" type="number" min={1} max={20} inputMode="numeric" value={x.sets || ''} aria-label={`Sets of ${title}`}
                        onChange={e => setExercise(d, x.key, { sets: Math.min(20, Math.max(0, Math.round(Number(e.target.value)))) })}
                        onBlur={() => { if (!x.sets) setExercise(d, x.key, { sets: 1 }) }} />
                    </label>
                    <label><span>Reps</span>
                      <input className="input" value={x.reps} maxLength={20} aria-label={`Reps of ${title}`} onChange={e => setExercise(d, x.key, { reps: e.target.value })} />
                    </label>
                    <Button aria-label={`Change ${title}`} onClick={() => setPicking({ day: d.key, key: x.key })}>Change</Button>
                    <button type="button" className="icon-btn" aria-label={`Remove ${title}`}
                      onClick={() => setDay(d.key, { exercises: d.exercises.filter(y => y.key !== x.key) })}><Icon name="close" /></button>
                  </li>
                )
              })}
            </ul>
            <Button aria-label={`Add exercise to ${d.name}`} onClick={() => setPicking({ day: d.key, key: null })}>Add exercise</Button>
          </Panel>
        ))}
      </div>
      <Panel title="Save">
        <label className="gym-check"><input type="checkbox" checked={asPlan} onChange={e => setAsPlan(e.target.checked)} /> Follow this as my plan</label>
        <p className="gym-dim">{!asPlan ? 'Only the routines are saved.'
          : days.some(d => d.weekdays.length) ? 'Each workout shows on the dashboard on its days.'
          : 'No weekdays are picked, so the workouts come up one after another.'}</p>
        {replaced.length > 0 && <p>Replaces the exercises in {replaced.map(d => d.name.trim()).join(', ')}. Your history stays.</p>}
        {blocked && <p role="status">{blocked}</p>}
        {failed && <p className="tt-error" role="alert">Not everything was saved. Check your connection and press Save again; nothing will be added twice.</p>}
        <div className="tt-actions">
          <Button variant="solid" disabled={!!blocked || saving || !all.length} onClick={() => void confirm(days)}>Save</Button>
          <Button disabled={saving} onClick={() => { if (window.confirm('Discard this plan?')) setDays(null) }}>Start over</Button>
        </div>
      </Panel>
      {picking && (
        <ExercisePicker workouts={workouts.all} onClose={() => setPicking(null)} onPick={exerciseId => {
          const d = days.find(x => x.key === picking.day)!
          if (picking.key) setExercise(d, picking.key, { exerciseId })
          else setDay(d.key, { exercises: [...d.exercises, { key: newId(), exerciseId, written: '', muscle: '', sets: 3, reps: '' }] })
          setPicking(null)
        }} />
      )}
    </div>
  )
}
