import { useRef, useState, type FormEvent } from 'react'
import { useStore } from '../../data/StoreContext'
import { movedClasses } from '../../features/timetable/importPlan'
import { DEFAULT_PROFILE, type GradePoint, type Profile } from '../../data/types'
import { Button, Field, Icon, Panel, Sheet, useToast } from '../../ui'
import { plural, withSemester } from './Grades'
import './college-marks.css'

/** Brings its own panels, so do not put it inside one. */
export default function CollegeSettings() {
  const { profile } = useStore().data
  return (
    <div className="college-marks">
      {/* keyed so that dates typed for one semester are never saved to another */}
      <SemesterSettings key={profile.currentSemester} />
      <AttendanceSettings />
      <ScaleSettings />
    </div>
  )
}

// Every save here goes to the profile: await it, say how it went, and report whether it worked.
function useSaveProfile() {
  const store = useStore()
  const toast = useToast()
  return async (patch: Partial<Profile>, done?: string) => {
    try {
      await store.saveProfile(patch)
      if (done) toast(done)
      return true
    } catch {
      toast('Could not save. Try again.')
      return false
    }
  }
}

function SemesterSettings() {
  const store = useStore()
  const toast = useToast()
  const { profile } = store.data
  const save = useSaveProfile()
  const number = profile.currentSemester
  const saved = profile.semesters.find(s => s.number === number)
  const [draft, setDraft] = useState<{ start: string; end: string } | null>(null)
  const [error, setError] = useState('')
  const value = draft ?? { start: saved?.start ?? '', end: saved?.end ?? '' }
  const choices = Array.from({ length: Math.max(12, number) }, (_, i) => i + 1)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // A half-typed date reads as empty, which would silently clear the saved one.
    if ([...e.currentTarget.querySelectorAll('input')].some(i => i.validity.badInput)) return setError('Enter the whole date.')
    if (value.start && value.end && value.end <= value.start) return setError('The end date must be after the start date.')
    setError('')
    // Classes first: while the old end is still saved, "Save dates" again finds the ones that were missed.
    try {
      for (const item of movedClasses(store.data, number, saved?.end, value.end || null)) await store.save('items', item)
    } catch {
      return toast('Not every class got the new end date. Save again.')
    }
    const semesters = withSemester(profile.semesters, number, { start: value.start || null, end: value.end || null })
    if (await save({ semesters }, 'Dates saved')) setDraft(null)
  }

  return (
    <Panel title="Semester">
      <div className="field">
        <label htmlFor="college-current">Current semester</label>
        <select id="college-current" className="input" value={number} onChange={e => save({ currentSemester: Number(e.target.value) })}>
          {choices.map(n => <option key={n} value={n}>Semester {n}</option>)}
        </select>
      </div>
      <form onSubmit={submit} noValidate className="college-form">
        <Field label="Semester starts" type="date" value={value.start} onChange={e => setDraft({ ...value, start: e.target.value })} />
        <Field label="Semester ends" type="date" value={value.end} error={error} onChange={e => setDraft({ ...value, end: e.target.value })} />
        <Button type="submit" className="college-submit">Save dates</Button>
      </form>
    </Panel>
  )
}

function AttendanceSettings() {
  const { attendance } = useStore().data.profile
  const save = useSaveProfile()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const value = draft ?? String(attendance.target)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const target = Number(value)
    if (!/^\d+(\.\d{1,2})?$/.test(value.trim()) || target < 1 || target > 100) return setError('Enter a target from 1 to 100.')
    setError('')
    if (await save({ attendance: { ...attendance, target } }, 'Target saved')) setDraft(null)
  }

  return (
    <Panel title="Attendance">
      <label className="college-switch">
        <input type="checkbox" checked={attendance.on} onChange={e => save({ attendance: { ...attendance, on: e.target.checked } })} />
        Track attendance
      </label>
      {attendance.on && (
        <form onSubmit={submit} noValidate>
          <Field label="Attendance target (%)" inputMode="decimal" autoComplete="off" value={value} error={error}
            onChange={e => setDraft(e.target.value)} />
          <Button type="submit" className="college-submit">Save target</Button>
        </form>
      )}
    </Panel>
  )
}

// `was` is the saved name of the row, so a rename can carry the subjects with it.
type Row = { key: number; was: string | null; grade: string; points: string }
let nextKey = 0
const toRows = (scale: GradePoint[], saved: GradePoint[]): Row[] => scale.map(g =>
  ({ key: ++nextKey, was: saved.some(s => s.grade === g.grade) ? g.grade : null, grade: g.grade, points: String(g.points) }))

function problem(rows: Row[]): string {
  if (!rows.length) return 'Keep at least one grade.'
  const seen = new Set<string>()
  for (const { grade, points } of rows) {
    const name = grade.trim()
    if (!name) return 'Give every grade a name.'
    if (seen.has(name.toLowerCase())) return `Two grades are called “${name}”.`
    seen.add(name.toLowerCase())
    if (!points.trim() || !(Number(points) >= 0 && Number(points) <= 100)) return `Points for ${name} must be from 0 to 100.`
  }
  return ''
}

function ScaleSettings() {
  const store = useStore()
  const toast = useToast()
  const save = useSaveProfile()
  const { profile, areas } = store.data
  const [draft, setDraft] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<{ next: Row[]; count: number } | null>(null)
  // The grade each subject had before this edit, so that a retry after a failed save never renames twice.
  const before = useRef(new Map<string, string>())
  const [saved, setSaved] = useState(() => toRows(profile.gradeScale, profile.gradeScale))
  const stale = JSON.stringify(saved.map(r => [r.grade, Number(r.points)])) !== JSON.stringify(profile.gradeScale.map(g => [g.grade, g.points]))
  if (stale) setSaved(toRows(profile.gradeScale, profile.gradeScale))
  const rows = draft ?? saved

  const change = (next: Row[]) => { setDraft(next); setError('') }
  const edit = (key: number, patch: Partial<Row>) => change(rows.map(r => (r.key === key ? { ...r, ...patch } : r)))

  // Asks first when the change would leave a subject's grade out of the scale.
  function drop(next: Row[]) {
    const kept = new Set(next.map(r => r.was))
    const lost = new Set(rows.map(r => r.was).filter(was => was && !kept.has(was)))
    const count = areas.filter(a => a.subject?.grade && lost.has(a.subject.grade)).length
    if (count) setAsk({ next, count })
    else change(next)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const wrong = problem(rows)
    setError(wrong)
    if (wrong) return
    const names = new Map(rows.flatMap(r => (r.was ? [[r.was, r.grade.trim()] as const] : [])))
    if (!await save({ gradeScale: rows.map(r => ({ grade: r.grade.trim(), points: Number(r.points) })) })) return
    try {
      for (const area of areas) {
        const old = before.current.get(area.id) ?? area.subject?.grade
        const name = old ? names.get(old) : undefined
        if (!area.subject || !name || name === area.subject.grade) continue
        before.current.set(area.id, old!)
        await store.save('areas', { ...area, subject: { ...area.subject, grade: name } })
      }
    } catch {
      return toast('Scale saved, but not every subject was renamed. Save again.')
    }
    before.current.clear()
    setDraft(null)
    toast('Grade scale saved')
  }

  return (
    <Panel title="Grade scale">
      <form onSubmit={submit} noValidate>
        <ul className="college-list college-scale">
          <li className="college-scale-row college-scale-head" aria-hidden="true"><span>Grade</span><span>Points</span></li>
          {rows.map((r, i) => (
            <li key={r.key} className="college-scale-row">
              <input className="input" aria-label={`Name of grade ${i + 1}`} autoComplete="off" value={r.grade}
                onChange={e => edit(r.key, { grade: e.target.value })} />
              <input className="input" aria-label={`Points for grade ${i + 1}`} inputMode="decimal" autoComplete="off" value={r.points}
                onChange={e => edit(r.key, { points: e.target.value })} />
              <button type="button" className="icon-btn" aria-label={`Remove grade ${r.grade || i + 1}`}
                onClick={() => drop(rows.filter(x => x.key !== r.key))}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="college-actions">
          <Button type="submit" variant="solid">Save grade scale</Button>
          <Button type="button" onClick={() => change([...rows, { key: ++nextKey, was: null, grade: '', points: '' }])}>Add a grade</Button>
          <Button type="button" onClick={() => drop(toRows(DEFAULT_PROFILE.gradeScale, profile.gradeScale))}>Reset to default</Button>
        </div>
      </form>
      <Sheet open={!!ask} onClose={() => setAsk(null)} title="Remove a grade in use?">
        {ask && (
          <>
            <p>{plural(ask.count, 'subject has', 'subjects have')} a grade that would be removed. {ask.count === 1 ? 'It' : 'They'} will count as pending until you pick a new grade.</p>
            <div className="college-actions">
              <Button variant="danger" onClick={() => { change(ask.next); setAsk(null) }}>Remove</Button>
              <Button onClick={() => setAsk(null)}>Keep</Button>
            </div>
          </>
        )}
      </Sheet>
    </Panel>
  )
}
