import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { useLatestData, useStore } from '../../data/StoreContext'
import type { Area, Semester } from '../../data/types'
import { cgpa, sgpa } from '../../lib/grades'
import { Button, Field, Panel, Sheet, useToast } from '../../ui'
import { MarkLabels, MarkSheet } from './Marks'
import { focusFirstInvalid } from './parts'
import './college-marks.css'

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The semesters with one of them changed, added if it was not there yet. */
export function withSemester(semesters: Semester[], number: number, patch: Partial<Semester>): Semester[] {
  const old = semesters.find(s => s.number === number) ?? { number, start: null, end: null, manual: null }
  return [...semesters.filter(s => s.number !== number), { ...old, ...patch }].sort((a, b) => a.number - b.number)
}

const DECIMAL = /^\d+(\.\d{1,2})?$/

function Figure({ name, value }: { name: string; value: number | null }) {
  return (
    <div className="college-figure" role="group" aria-label={name}>
      <span className="college-figure-name">{name}</span>
      {value === null
        ? <span className="college-figure-none">Not yet</span>
        : <span className="college-figure-value">{value.toFixed(2)}</span>}
    </div>
  )
}

export default function Grades() {
  const store = useStore()
  const toast = useToast()
  const { profile, areas } = store.data
  const { gradeScale: scale, semesters, currentSemester: current } = profile
  const [adding, setAdding] = useState(false)
  const [marking, setMarking] = useState<Area | null>(null)
  // Undo runs later, so it must build on the semesters as they are then.
  const latest = useLatestData()

  const subjects = areas.filter(a => a.module === 'college' && a.subject)
  const of = (number: number) => subjects.filter(a => a.subject!.semester === number)
  const manualOf = (number: number) => semesters.find(s => s.number === number)?.manual ?? null
  const others = [...new Set([...semesters.filter(s => s.manual).map(s => s.number), ...subjects.map(a => a.subject!.semester)])]
    .filter(n => n !== current).sort((a, b) => b - a)
  const total = cgpa(areas, semesters, scale)
  const now = manualOf(current)?.sgpa ?? sgpa(of(current), scale).value

  async function setGrade(area: Area, grade: string) {
    try {
      await store.save('areas', { ...area, subject: { ...area.subject!, grade: grade || null } })
    } catch {
      toast('Could not save the grade. Try again.')
    }
  }

  const saveManual = (number: number, manual: Semester['manual']) =>
    store.saveProfile({ semesters: withSemester(latest.current.profile.semesters, number, { manual }) })

  async function setManual(number: number, manual: Semester['manual']) {
    try {
      await saveManual(number, manual)
      return true
    } catch {
      toast('Could not save the semester. Try again.')
      return false
    }
  }

  async function leaveManual(number: number) {
    const old = manualOf(number)
    if (await setManual(number, null)) {
      toast(of(number).length ? `Semester ${number} uses its subjects now` : `Semester ${number} removed`, () => void setManual(number, old))
    }
  }

  function semester(number: number) {
    const manual = manualOf(number)
    const list = of(number)
    const worked = sgpa(list, scale)
    const value = manual?.sgpa ?? worked.value
    return (
      <Panel key={number} title={number === current ? `Semester ${number} (current)` : `Semester ${number}`}>
        <p className="college-facts">
          <span>{value === null ? 'No SGPA yet' : <>SGPA <strong>{value.toFixed(2)}</strong></>}</span>
          <span>{plural(manual?.credits ?? worked.credits, 'credit')}{!manual && ' graded'}</span>
          {!manual && worked.pending > 0 && <span>{plural(worked.pending, 'subject')} pending</span>}
          {manual && <span>Entered by hand</span>}
        </p>
        {manual ? (
          <>
            {list.length > 0 && <p className="college-note">{plural(list.length, 'subject is', 'subjects are')} not counted while this is entered by hand.</p>}
            <Button onClick={() => leaveManual(number)}>{list.length ? 'Use subjects instead' : 'Remove semester'}</Button>
          </>
        ) : list.length === 0 ? (
          <p className="college-note">No subjects in this semester yet.</p>
        ) : (
          <ul className="college-list">
            {list.map(area => {
              const { credits, grade, code } = area.subject!
              return (
                <li key={area.id} className="college-subject">
                  <span className="college-subject-name">
                    {code && <strong>{code}</strong>}
                    <Link to={`/subject/${area.id}`}>{area.name}</Link>
                    <small>{credits > 0 ? plural(credits, 'credit') : 'Non-credit'}{area.hidden && ', hidden'}</small>
                    <MarkLabels area={area} />
                  </span>
                  <span className="college-subject-tools">
                  <Button aria-label={`Add marks in ${area.name}`} onClick={() => setMarking(area)}>Add marks</Button>
                  <select className="input college-grade" aria-label={`Grade for ${area.name}`} value={grade ?? ''}
                    onChange={e => setGrade(area, e.target.value)}>
                    <option value="">Not graded</option>
                    {scale.map(g => <option key={g.grade} value={g.grade}>{g.grade}</option>)}
                    {grade && !scale.some(g => g.grade === grade) && <option value={grade}>{grade} (not in your scale)</option>}
                  </select>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    )
  }

  return (
    <div className="college-marks">
      <Panel title="Grades">
        <div className="college-figures">
          <Figure name="CGPA" value={total.value} />
          <Figure name="This semester’s SGPA" value={now} />
        </div>
        {total.value === null
          ? <p className="college-note">Pick a grade for each subject and your SGPA and CGPA are worked out from the credits.</p>
          : <p className="college-note">CGPA over {plural(total.credits, 'credit')}.</p>}
      </Panel>
      {[current, ...others].map(semester)}
      <Button className="college-add" onClick={() => setAdding(true)}>Add a past semester</Button>
      {marking && <MarkSheet area={marking} mark={null} onClose={() => setMarking(null)} />}
      <Sheet open={adding} ask onClose={() => setAdding(false)} title="Add a past semester">
        <PastSemester
          max={Math.max(...scale.map(g => g.points))}
          current={current}
          taken={semesters.filter(s => s.manual).map(s => s.number)}
          // A failure shows in the sheet: a toast would be behind it.
          onAdd={async (number, manual) => { await saveManual(number, manual); setAdding(false) }}
        />
      </Sheet>
    </div>
  )
}

type PastProps = { max: number; current: number; taken: number[]; onAdd: (number: number, manual: { sgpa: number; credits: number }) => Promise<void> }

function PastSemester({ max, current, taken, onAdd }: PastProps) {
  const [draft, setDraft] = useState({ number: '', sgpa: '', credits: '' })
  const [errors, setErrors] = useState<Partial<typeof draft>>({})
  const [failed, setFailed] = useState(false)
  const field = (key: keyof typeof draft) => ({
    value: draft[key], error: errors[key], autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }),
  })

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const number = Number(draft.number)
    const found: Partial<typeof draft> = {}
    if (!/^[1-9]\d?$/.test(draft.number.trim())) found.number = 'Enter a semester number, such as 1.'
    else if (number === current) found.number = `Semester ${number} is your current semester. Change that in Settings.`
    else if (taken.includes(number)) found.number = `Semester ${number} is already entered by hand.`
    if (!DECIMAL.test(draft.sgpa.trim()) || Number(draft.sgpa) > max) found.sgpa = `Enter an SGPA from 0 to ${max}, with up to 2 decimals.`
    if (!(Number(draft.credits) > 0 && Number.isFinite(Number(draft.credits)))) found.credits = 'Enter credits above 0.'
    const form = e.currentTarget
    flushSync(() => { setErrors(found); setFailed(false) })
    if (Object.keys(found).length) return focusFirstInvalid(form)
    try {
      await onAdd(number, { sgpa: Number(draft.sgpa), credits: Number(draft.credits) })
    } catch {
      setFailed(true)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Semester number" inputMode="numeric" autoFocus {...field('number')} />
      <Field label="SGPA" inputMode="decimal" {...field('sgpa')} />
      <Field label="Credits" inputMode="decimal" {...field('credits')} />
      {failed && <p className="field-error" role="alert">Could not save the semester. Try again.</p>}
      <Button type="submit" variant="solid" className="college-submit">Add semester</Button>
    </form>
  )
}
