import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLatestData, useStore } from '../../data/StoreContext'
import { newId, type Area, type Mark } from '../../data/types'
import { markTotal } from '../../lib/marks'
import { Button, Field, Panel, Row, Sheet, Stats, useToast } from '../../ui'
import { focusFirstInvalid } from './parts'
import './college-marks.css'

const USUAL = ['Mid-sem 1', 'Mid-sem 2', 'Internals', 'Quiz', 'Assignment', 'Lab', 'End-sem']
const NUMBER = /^\d+(\.\d{1,2})?$/
const score = (m: Mark) => (m.got === null ? `Out of ${m.outOf}` : `${m.got} / ${m.outOf}`)

/** The marks of one subject as small labels, for lists. Nothing when there are none. */
export function MarkLabels({ area }: { area: Area }) {
  const marks = area.subject?.marks ?? []
  return marks.length ? (
    <ul className="marks-labels" aria-label={`Marks in ${area.name}`}>
      {marks.map(m => <li key={m.id}>{m.name} <strong>{score(m)}</strong></li>)}
    </ul>
  ) : null
}

export default function Marks({ area }: { area: Area }) {
  const [editing, setEditing] = useState<Mark | 'new' | null>(null)
  const marks = area.subject?.marks ?? []
  const total = markTotal(marks)
  return (
    <Panel title="Marks" action={<Button aria-label="Add marks" onClick={() => setEditing('new')}>Add</Button>}>
      {marks.length ? (
        <>
          {total.percent !== null && <Stats list={[['Marks so far', <>{total.got}<small> / {total.outOf}</small></>], ['Of what is marked', `${total.percent}%`]]} />}
          <ul className="college-list">
            {marks.map(m => (
              <li key={m.id} className="marks-line">
                <Row title={m.name} meta={m.got === null ? `Not marked yet, out of ${m.outOf}` : score(m)} onOpen={() => setEditing(m)} />
                {m.got !== null && <span className="college-meter" aria-hidden="true"><span style={{ transform: `scaleX(${Math.min(1, m.got / m.outOf)})` }} /></span>}
              </li>
            ))}
          </ul>
        </>
      ) : <p className="college-dim">Mid-sems, internals, quizzes and labs go here, each with its own total. They do not change your SGPA; the grade does.</p>}
      {editing && <MarkSheet area={area} mark={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Panel>
  )
}

/** Add marks to a subject (no `mark`) or change them. */
export function MarkSheet({ area, mark, onClose }: { area: Area; mark: Mark | null; onClose: () => void }) {
  const store = useStore()
  const latest = useLatestData()
  const toast = useToast()
  const [id] = useState(() => mark?.id ?? newId())
  const [draft, setDraft] = useState({ name: mark?.name ?? '', got: mark?.got?.toString() ?? '', outOf: mark?.outOf.toString() ?? '' })
  const [errors, setErrors] = useState<Partial<typeof draft>>({})
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const free = USUAL.filter(n => !area.subject?.marks?.some(m => m.name === n))
  const field = (key: keyof typeof draft) => ({
    value: draft[key], error: errors[key], autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => setDraft(d => ({ ...d, [key]: e.target.value })),
  })

  // Always built on the subject as it is now: its grade or other marks may have changed since.
  const write = (change: (marks: Mark[]) => Mark[]) => {
    const now = latest.current.areas.find(a => a.id === area.id)
    if (!now?.subject) return Promise.resolve()
    return store.save('areas', { ...now, subject: { ...now.subject, marks: change(now.subject.marks ?? []) } })
  }
  const put = (m: Mark) => write(marks => (marks.some(x => x.id === m.id) ? marks.map(x => (x.id === m.id ? m : x)) : [...marks, m]))

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    const [name, got, outOf] = [draft.name.trim(), draft.got.trim(), draft.outOf.trim()]
    const found: Partial<typeof draft> = {}
    if (!name) found.name = 'Add a name, such as Mid-sem 1.'
    if (!NUMBER.test(outOf) || Number(outOf) <= 0) found.outOf = 'Enter the full marks, above 0.'
    // More than the total is allowed: some teachers give bonus marks.
    if (got && !NUMBER.test(got)) found.got = 'Enter a number, or leave it empty until it is marked.'
    flushSync(() => { setErrors(found); setFailed(false) })
    if (Object.keys(found).length) return focusFirstInvalid(form)
    setBusy(true)
    try {
      await put({ id, name, got: got ? Number(got) : null, outOf: Number(outOf) })
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  function remove() {
    onClose()
    write(marks => marks.filter(m => m.id !== id)).then(
      () => toast(`${mark!.name} deleted`, () => { put(mark!).catch(() => toast('Could not undo. Check your connection.')) }),
      () => toast('Could not delete. Check your connection.'),
    )
  }

  return (
    <Sheet open ask onClose={onClose} title={mark ? `Edit ${mark.name}` : `Marks in ${area.name}`}>
      <form className="college-form" onSubmit={submit} noValidate>
        <Field label="Name" maxLength={40} {...field('name')} autoFocus={!mark} />
        {!mark && free.length > 0 && (
          <div className="marks-names" role="group" aria-label="Usual names">
            {free.map(n => <Button key={n} type="button" aria-pressed={draft.name === n} onClick={() => setDraft(d => ({ ...d, name: n }))}>{n}</Button>)}
          </div>
        )}
        <div className="college-pair">
          <Field label="Marks you got" inputMode="decimal" {...field('got')} />
          <Field label="Out of" inputMode="decimal" {...field('outOf')} />
        </div>
        <p className="college-dim">Leave "Marks you got" empty until it is marked.</p>
        {failed && <p className="field-error" role="alert">Could not save. Check your connection and try again.</p>}
        <div className="college-actions">
          {mark && <Button type="button" variant="danger" onClick={remove}>Delete</Button>}
          <Button type="submit" variant="solid" disabled={busy}>Save</Button>
        </div>
      </form>
    </Sheet>
  )
}
