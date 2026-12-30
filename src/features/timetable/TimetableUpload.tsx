// Upload a timetable, check what was read, confirm. Nothing is saved before Confirm.
import { useEffect, useId, useRef, useState } from 'react'
import { useStore } from '../../data/StoreContext'
import { newId } from '../../data/types'
import { formatDay, formatTime, toDateStr } from '../../lib/dates'
import { Button, Field, Icon, Panel } from '../../ui'
import { useUnsaved } from '../../modules/shared/useUnsaved'
import { listed, planImport, type TimetableResult, type TimetableRow, type TimetableSubject } from './importPlan'
import './timetable.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const MAX_BYTES = 5 * 1024 * 1024
const UNAVAILABLE = 'Timetable reading is not available. Check that Claude Code is installed and signed in, or type it in.'
const ERRORS: Record<string, string> = {
  not_timetable: "We couldn't find a timetable in that file. Try a clearer photo, or type it in.",
  unsupported: 'Use a JPG, PNG, WebP, HEIC or PDF.',
  too_large: 'That file is over 5 MB. Try a smaller photo.',
  unavailable: UNAVAILABLE,
  failed: "Couldn't read that file. Try again, or type it in.",
}

type Row = TimetableRow & { key: string; include: boolean }
type Subject = TimetableSubject & { key: string }
interface Draft {
  rows: Row[]; subjects: Subject[]; semester: string; start: string; end: string
  source: { url: string; pdf: boolean } | null
}
type Stage = { at: 'pick'; error?: string } | { at: 'reading' } | { at: 'review' } | { at: 'done'; message: string; ended: string | null }

const toMinutes = (v: string) => (v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : -1)
const toValue = (min: number) => (min < 0 ? '' : formatTime(min))
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function problem(r: Row): string | null {
  if (!r.subject.trim()) return 'Needs a subject.'
  if (r.start < 0 || r.end < 0) return 'Needs a start and end time.'
  return r.end <= r.start ? 'Ends before it starts.' : null
}

export default function TimetableUpload() {
  const { data, save, saveProfile } = useStore()
  const [stage, setStage] = useState<Stage>({ at: 'pick' })
  const [draft, setDraft] = useState<Draft | null>(null)
  useUnsaved(!!draft)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  // Kept after a failed save so that trying again sends the same rows with the same ids.
  const pending = useRef<{ from: string; plan: ReturnType<typeof planImport>; message: string } | null>(null)
  // The reader runs on the laptop only, so from a phone over Wi-Fi the photo is not even sent.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  const today = toDateStr(new Date())

  useEffect(() => () => request.current?.abort(), [])
  const url = draft?.source?.url
  useEffect(() => () => { if (url?.startsWith('blob:')) URL.revokeObjectURL(url) }, [url])

  function review(result: TimetableResult | null, source: Draft['source']) {
    const number = result?.term.semester ?? data.profile.currentSemester
    const known = data.profile.semesters.find(s => s.number === number)
    pending.current = null
    setFailed(false)
    setDraft({
      rows: (result?.rows ?? []).map(r => ({ ...r, key: newId(), include: r.isSubject })),
      subjects: (result?.subjects ?? []).map(s => ({ ...s, key: newId() })),
      semester: String(number),
      start: result?.term.start ?? known?.start ?? '',
      end: result?.term.end ?? known?.end ?? '',
      source,
    })
    setStage({ at: 'review' })
  }

  async function read(file: File) {
    if (file.size > MAX_BYTES) return setStage({ at: 'pick', error: ERRORS.too_large })
    const controller = new AbortController()
    request.current = controller
    setStage({ at: 'reading' })
    let answer: TimetableResult | { error: string }
    try {
      const res = await fetch('/api/timetable', { method: 'POST', body: file, signal: controller.signal })
      answer = await res.json().catch(() => ({ error: 'unavailable' }))
    } catch {
      answer = { error: 'failed' }
    }
    if (controller.signal.aborted) return
    if ('error' in answer) return setStage({ at: 'pick', error: ERRORS[answer.error] ?? ERRORS.failed })
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    review(answer, { url: answer.preview ?? URL.createObjectURL(file), pdf })
  }

  function cancel() {
    request.current?.abort()
    setDraft(null)
    setStage({ at: 'pick' })
  }

  async function confirm(d: Draft) {
    setSaving(true)
    setFailed(false)
    try {
      const rows = d.rows.filter(r => r.include)
      const number = Number(d.semester)
      const semester = { number, start: d.start, end: d.end, manual: data.profile.semesters.find(s => s.number === number)?.manual ?? null }
      const from = JSON.stringify([rows, d.subjects, semester])
      if (pending.current?.from !== from) {
        const plan = planImport(rows, d.subjects, data, semester)
        pending.current = { from, plan, message: summary(plan, new Set(data.items.map(i => i.id))) }
      }
      const { plan, message } = pending.current
      for (const area of plan.areas) await save('areas', area)
      for (const item of plan.items) await save('items', item)
      // The dates last: until they are saved, a retry still knows which classes carried the old end.
      await saveProfile({
        semesters: [...data.profile.semesters.filter(s => s.number !== number), semester].sort((a, b) => a.number - b.number),
        currentSemester: Math.max(number, data.profile.currentSemester),
      })
      pending.current = null
      setDraft(null)
      setStage({ at: 'done', message, ended: d.end < today ? d.end : null })
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  if (stage.at === 'reading') return <Reading onCancel={cancel} />

  if (stage.at === 'done') {
    return (
      <Panel title="Timetable saved">
        <p role="status">{stage.message}</p>
        {stage.ended && <p className="tt-note">{ended(stage.ended, today)}</p>}
        <div className="tt-actions"><Button onClick={() => setStage({ at: 'pick' })}>Upload another</Button></div>
      </Panel>
    )
  }

  if (stage.at === 'pick' || !draft) {
    return (
      <Panel title="Upload your timetable">
        {local ? (
          <>
            <p className="tt-note">A photo, screenshot or PDF. You check every class before anything is saved. The file is sent to Claude through your own login and is not kept.</p>
            <label className="tt-file">
              <span>Photo or PDF of your timetable</span>
              <input
                type="file"
                className="input"
                accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf"
                onChange={e => { const file = e.target.files?.[0]; if (file) void read(file) }}
              />
            </label>
          </>
        ) : <p>Timetable reading works on the laptop for now</p>}
        {stage.at === 'pick' && stage.error && <p className="tt-error" role="alert">{stage.error}</p>}
        <div className="tt-actions"><Button onClick={() => review(null, null)}>Type it in</Button></div>
      </Panel>
    )
  }

  const d = draft
  const change = (patch: Partial<Draft>) => setDraft({ ...d, ...patch })
  const setRow = (key: string, patch: Partial<Row>) => change({ rows: d.rows.map(r => (r.key === key ? { ...r, ...patch } : r)) })
  const setSubject = (key: string, patch: Partial<Subject>) => change({ subjects: d.subjects.map(s => (s.key === key ? { ...s, ...patch } : s)) })
  const addRow = (day: number) => change({
    rows: [...d.rows, { key: newId(), include: true, subject: '', day, start: -1, end: -1, place: '', unclear: false, isSubject: true }],
  })
  const ticked = d.rows.filter(r => r.include)
  const unclear = d.rows.filter(r => r.unclear).length
  const number = Number(d.semester)
  const blocked = ticked.length === 0 ? 'Add or tick at least one class.'
    : ticked.some(problem) ? 'Fix or untick the rows marked above.'
    : !d.start || !d.end ? 'Add the semester start and end dates.'
    : d.end <= d.start ? 'The semester ends before it starts.'
    : !Number.isInteger(number) || number < 1 || number > 20 ? 'Give a semester number from 1 to 20.'
    : null

  return (
    <div className={d.source ? 'tt-review' : 'tt-review tt-typed'}>
      {d.source && <Original {...d.source} />}
      <div className="tt-read">
        <Panel title="Classes">
          {d.source && (
            <p className="tt-note">
              Check each row against your file.{unclear > 0 && ` ${plural(unclear, 'row was', 'rows were')} hard to read.`}
            </p>
          )}
          {WEEK.map(day => (
            <fieldset key={day} className="tt-day">
              <legend>{DAYS[day]}</legend>
              {d.rows.filter(r => r.day === day).sort(byStart).map(r => (
                <ClassRow key={r.key} row={r} match={listed(r.subject, d.subjects)?.name}
                  unlisted={d.subjects.length > 0 && r.isSubject && !!r.subject.trim() && !listed(r.subject, d.subjects)}
                  onChange={patch => setRow(r.key, patch)} onRemove={() => change({ rows: d.rows.filter(x => x.key !== r.key) })} />
              ))}
              <button type="button" className="tt-add" aria-label={`Add a class on ${DAYS[day]}`} onClick={() => addRow(day)}>
                <Icon name="add" /> Add a class
              </button>
            </fieldset>
          ))}
        </Panel>

        <Panel title="Subjects" action={
          <Button onClick={() => change({ subjects: [...d.subjects, { key: newId(), code: '', name: '', credits: null }] })}>Add subject</Button>
        }>
          <p className="tt-note">Blank credits count as non-credit. Subjects you already have keep their credits and grade.</p>
          {d.subjects.map(s => (
            <div key={s.key} className="tt-subject">
              <Field label="Code" value={s.code} maxLength={30} autoComplete="off" onChange={e => setSubject(s.key, { code: e.target.value })} />
              <Field label="Full name" value={s.name} maxLength={120} autoComplete="off" onChange={e => setSubject(s.key, { name: e.target.value })} />
              <Field label="Credits" type="number" min={0} max={40} step="any" inputMode="decimal" value={s.credits ?? ''}
                onChange={e => setSubject(s.key, { credits: e.target.value === '' ? null : Math.min(40, Math.max(0, Number(e.target.value))) })} />
              <button type="button" className="icon-btn" aria-label={`Remove subject ${s.code || s.name}`}
                onClick={() => change({ subjects: d.subjects.filter(x => x.key !== s.key) })}><Icon name="close" /></button>
            </div>
          ))}
        </Panel>

        <Panel title="Semester">
          <div className="tt-term">
            <Field label="Semester number" type="number" min={1} max={20} inputMode="numeric" value={d.semester} onChange={e => change({ semester: e.target.value })} />
            <Field label="Semester starts" type="date" value={d.start} onChange={e => change({ start: e.target.value })} />
            <Field label="Semester ends" type="date" value={d.end} onChange={e => change({ end: e.target.value })} />
          </div>
          {d.end && d.end < today && <p className="tt-note">{ended(d.end, today)}</p>}
          {!data.profile.modules.includes('events') && ticked.some(r => !r.isSubject) && (
            <p className="tt-note">Events is switched off, so weekly events stay hidden until you turn it on.</p>
          )}
          {failed && <p className="tt-error" role="alert">Not everything was saved. Check your connection and press Confirm again; nothing will be added twice.</p>}
          {blocked && <p className="tt-note" id="tt-blocked">{blocked}</p>}
          <div className="tt-actions">
            <Button variant="solid" disabled={!!blocked || saving} aria-describedby={blocked ? 'tt-blocked' : undefined} onClick={() => void confirm(d)}>Confirm</Button>
            <Button onClick={cancel} disabled={saving}>Cancel</Button>
          </div>
        </Panel>
      </div>
    </div>
  )
}

const byStart = (a: Row, b: Row) => (a.start < 0 ? 1441 : a.start) - (b.start < 0 ? 1441 : b.start)
const ended = (end: string, today: string) => `This semester ended on ${formatDay(end, today)}, so these classes will not show as upcoming.`

function summary(plan: ReturnType<typeof planImport>, existing: Set<string>): string {
  const added = plan.items.filter(i => !existing.has(i.id))
  const classes = added.filter(i => i.kind === 'class')
  const events = added.length - classes.length
  const parts = [
    classes.length && `${plural(classes.length, 'class', 'classes')} in ${plural(new Set(classes.map(i => i.areaId)).size, 'subject')}`,
    events && plural(events, 'weekly event'),
  ].filter(Boolean)
  const updated = plan.updated && `updated ${plan.updated} already there`
  if (!parts.length) return updated ? `U${updated.slice(1)}` : 'Nothing new to add. Your timetable is already saved.'
  return [`Added ${parts.join(' and ')}`, updated].filter(Boolean).join(', ')
}

function ClassRow({ row, match, unlisted, onChange, onRemove }: {
  row: Row; match?: string; unlisted: boolean; onChange: (patch: Partial<Row>) => void; onRemove: () => void
}) {
  const wrong = row.include ? problem(row) : null
  const wrongId = useId()
  // Ties the message to the field it is about.
  const flag = (bad: boolean) => (wrong && bad ? { 'aria-invalid': true, 'aria-describedby': wrongId } : {})
  const name = row.subject || 'new class'
  return (
    <div className={['tt-row', !row.include && 'is-off', row.unclear && 'is-unclear'].filter(Boolean).join(' ')}>
      <label className="tt-tick">
        <input type="checkbox" checked={row.include} aria-label={`Include ${name}`} onChange={e => onChange({ include: e.target.checked })} />
      </label>
      <label className="tt-cell tt-name"><span>Subject</span>
        <input className="input" {...flag(!row.subject.trim())} value={row.subject} maxLength={80} autoComplete="off" onChange={e => onChange({ subject: e.target.value })} />
      </label>
      <label className="tt-cell tt-start"><span>Start</span>
        <input className="input" type="time" {...flag(!!row.subject.trim() && row.start < 0)} value={toValue(row.start)} onChange={e => onChange({ start: toMinutes(e.target.value) })} />
      </label>
      <label className="tt-cell tt-end"><span>End</span>
        <input className="input" type="time" {...flag(!!row.subject.trim() && row.start >= 0 && row.end <= row.start)} value={toValue(row.end)} onChange={e => onChange({ end: toMinutes(e.target.value) })} />
      </label>
      <label className="tt-cell tt-room"><span>Room</span>
        <input className="input" value={row.place} maxLength={60} autoComplete="off" onChange={e => onChange({ place: e.target.value })} />
      </label>
      <button type="button" className="icon-btn tt-remove" aria-label={`Remove ${name}`} onClick={onRemove}><Icon name="close" /></button>
      <div className="tt-says">
        {match && <p>{match}</p>}
        {unlisted && <p>Not in the subject list, so it is added under this name.</p>}
        {!row.isSubject && <p>Not a subject. Tick it to add a weekly event.</p>}
        {row.unclear && <p className="tt-strong">Hard to read. Check this against your file.</p>}
        {wrong && <p className="tt-strong" id={wrongId}>{wrong}</p>}
      </div>
    </div>
  )
}

function Original({ url, pdf }: { url: string; pdf: boolean }) {
  const [zoom, setZoom] = useState(1)
  return (
    <div className="tt-original">
      <Panel title="Your file" action={pdf
        ? <a className="btn btn-quiet" href={url} target="_blank" rel="noreferrer">Open</a>
        : (
          <div className="tt-zoom">
            <Button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - .5)}>−</Button>
            <Button aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(zoom + .5)}>+</Button>
          </div>
        )}>
        {pdf ? <iframe className="tt-pdf" src={url} title="Your timetable" /> : (
          <div className="tt-scroll" tabIndex={0} role="region" aria-label="Your file, scroll to move around">
            <img src={url} alt="Your timetable" style={{ width: `${zoom * 100}%` }} />
          </div>
        )}
      </Panel>
    </div>
  )
}

// No percentage: the reader cannot say how far along it is, so this counts the wait instead.
function Reading({ onCancel }: { onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(s => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <Panel title="Reading your timetable">
      <p role="status">This can take up to a minute.</p>
      <progress className="tt-progress" aria-label="Reading" />
      <p className="tt-note">{plural(seconds, 'second')} so far</p>
      <div className="tt-actions"><Button onClick={onCancel}>Cancel</Button></div>
    </Panel>
  )
}
