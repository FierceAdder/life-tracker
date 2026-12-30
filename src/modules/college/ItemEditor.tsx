import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLatestData, useStore } from '../../data/StoreContext'
import type { Item, ItemKind } from '../../data/types'
import { formatDay, formatTime, toDateStr } from '../../lib/dates'
import { Button, Field, Sheet, useToast } from '../../ui'
import GoalEditor from '../goals/GoalEditor'
import { focusFirstInvalid } from './parts'
import './college.css'

type Name = 'days' | 'date' | 'endDate' | 'time' | 'endTime' | 'until' | 'place' | 'link' | 'note' | 'progress'

// Which fields each kind has, with the labels that differ. Anything not listed is kept as it was.
const event: Partial<Record<Name, string>> = { date: 'Date', endDate: 'End date', time: 'Start', endTime: 'End', place: 'Place', link: 'Link', note: 'Note' }
const FIELDS: Record<ItemKind, Partial<Record<Name, string>>> = {
  class: { days: 'Days', time: 'Start', endTime: 'End', place: 'Place', date: 'First day', until: 'Last day' },
  assignment: { date: 'Due date', time: 'Time', link: 'Link', note: 'Note' },
  exam: { date: 'Date', time: 'Start', endTime: 'End', place: 'Place', note: 'Note' },
  resource: { link: 'Link', note: 'Note' },
  event,
  contest: event,
  goal: {}, // has an editor of its own
  quest: { note: 'Note', link: 'Link' },
  habit: { days: 'Days' },
  task: { date: 'Date', time: 'Time', note: 'Note', progress: 'Progress (optional)' },
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The link to store: '' for none, null when it is not a web link. */
export function cleanUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text) return ''
  // "host:3000" is a port, not a scheme.
  if (!/^https?:\/\//i.test(text) && /^[a-z][a-z\d+.-]*:(?!\d)/i.test(text)) return null
  const url = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    new URL(url)
  } catch {
    return null
  }
  return url
}

const toMinutes = (t: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null)
const toClock = (min: number | null) => (min === null ? '' : formatTime(min))

type Props = { item: Item; onClose: () => void }

export default function ItemEditor({ item, onClose }: Props) {
  if (item.kind === 'goal' && item.source === 'user') return <GoalEditor item={item} onClose={onClose} />
  return item.source === 'google' ? <GoogleItem item={item} onClose={onClose} /> : <Editor item={item} onClose={onClose} />
}

function GoogleItem({ item, onClose }: Props) {
  const today = toDateStr(new Date())
  const url = cleanUrl(item.url)
  const when = [
    item.date && formatDay(item.date, today),
    item.endDate && item.endDate !== item.date && `to ${formatDay(item.endDate, today)}`,
    item.time !== null && formatTime(item.time),
    item.endTime !== null && `to ${formatTime(item.endTime)}`,
  ].filter(Boolean).join(' ')
  return (
    <Sheet open onClose={onClose} title={item.title}>
      <div className="college-read">
        {when && <p>{when}</p>}
        {item.place && <p>{item.place}</p>}
        {item.note && <p className="college-note">{item.note}</p>}
        {url && <p><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>}
        <p className="college-dim">This comes from Google Calendar. Change it there.</p>
      </div>
    </Sheet>
  )
}

function Editor({ item, onClose }: Props) {
  const store = useStore()
  const latest = useLatestData()
  const toast = useToast()
  const fields = FIELDS[item.kind]
  // Decided once: saving makes a new item exist while the sheet is still closing.
  const [isNew] = useState(() => !store.data.items.some(i => i.id === item.id))
  const hasSubject = item.module === 'college' && ['assignment', 'exam', 'resource', 'class'].includes(item.kind)
  const needsSubject = item.kind === 'class' || item.kind === 'resource'
  // A new weekly class ends with its subject's semester, not never. Blank when that date is unset or past.
  const semesterEnd = (areaId: string) => {
    const number = store.data.areas.find(a => a.id === areaId)?.subject?.semester
    const end = store.data.profile.semesters.find(s => s.number === number)?.end
    return isNew && item.kind === 'class' && end && end >= (item.date ?? toDateStr(new Date())) ? end : ''
  }
  const [initial] = useState(() => ({
    areaId: item.areaId ?? '',
    title: item.title,
    date: item.date ?? (isNew && item.kind === 'class' ? toDateStr(new Date()) : ''),
    endDate: item.endDate ?? '',
    time: toClock(item.time),
    endTime: toClock(item.endTime),
    days: item.repeat?.days ?? [],
    until: item.repeat?.until ?? semesterEnd(item.areaId ?? ''),
    place: item.place,
    link: item.url,
    note: item.note,
    target: item.progress ? String(item.progress.target) : '',
    unit: item.progress?.unit ?? '',
    have: item.progress ? String(item.progress.have) : '',
  }))
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<keyof typeof initial, string>>>({})
  const [failed, setFailed] = useState('')
  const busy = useRef(false)
  const daysError = useId()
  const noteId = useId()
  const subjectId = useId()

  // This semester's subjects first. The item's own subject stays listed even if hidden, so saving cannot drop it.
  const current = store.data.profile.currentSemester
  const subjects = store.data.areas
    .filter(a => a.module === 'college' && (!a.hidden || a.id === item.areaId))
    .sort((a, b) => Number(b.subject?.semester === current) - Number(a.subject?.semester === current))

  const set = (key: keyof typeof initial, value: string | number[]) => setForm(f => ({ ...f, [key]: value }))

  const close = () => {
    if (JSON.stringify(form) === JSON.stringify(initial) || window.confirm('Discard your changes?')) onClose()
  }

  function validate() {
    const found: typeof errors = {}
    if (!form.title.trim()) found.title = 'Add a title'
    if (hasSubject && needsSubject && !form.areaId) found.areaId = 'Pick a subject'
    if (fields.days && !form.days.length) found.days = 'Pick at least one day'
    if (fields.date) {
      if (item.kind === 'class' && !form.date) found.date = 'Add the first day'
      else if (fields.time && !form.date && (form.time || form.endTime)) found.date = 'Add a date for this time'
      else if (fields.endDate && form.endDate && !form.date) found.date = 'Add the start date'
    }
    if (fields.until && form.until && form.date && form.until < form.date) found.until = 'Last day is before the first day'
    if (fields.endDate && form.endDate && form.date && form.endDate < form.date) found.endDate = 'End date is before the start date'
    if (fields.endTime && form.endTime) {
      const later = !!fields.endDate && form.endDate > form.date
      if (!form.time) found.time = 'Add a start time'
      else if (!later && form.endTime <= form.time) found.endTime = 'End time must be after the start time'
    }
    if (fields.link && cleanUrl(form.link) === null) found.link = 'Use a web link that starts with http or https'
    if (fields.progress && (form.target || form.unit.trim() || form.have)) {
      if (!(Number(form.target) > 0)) found.target = 'Add a target above 0'
      if (!(Number(form.have || 0) >= 0)) found.have = 'This cannot be below 0'
    }
    return found
  }

  // Picking a subject moves the default Last day with it, but never a day the person chose.
  const pickSubject = (areaId: string) =>
    setForm(f => ({ ...f, areaId, until: f.until === semesterEnd(f.areaId) ? semesterEnd(areaId) : f.until }))

  function build(): Item {
    const next: Item = { ...item, title: form.title.trim() }
    if (hasSubject) next.areaId = form.areaId || null
    if (fields.date) next.date = form.date || null
    if (fields.endDate) next.endDate = form.endDate || null
    if (fields.time) next.time = toMinutes(form.time)
    if (fields.endTime) next.endTime = toMinutes(form.endTime)
    if (fields.days) {
      // A habit has no first day field: it starts the day it is made.
      next.date ??= toDateStr(new Date())
      next.repeat = { days: [...form.days].sort(), until: (fields.until ? form.until : item.repeat?.until) || null }
    }
    if (fields.place) next.place = form.place.trim()
    if (fields.link) next.url = cleanUrl(form.link) ?? ''
    if (fields.note) next.note = form.note.trim()
    if (fields.progress) {
      next.progress = form.target ? { have: Number(form.have || 0), target: Number(form.target), unit: form.unit.trim() } : null
    }
    return next
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    const form = e.currentTarget as HTMLElement
    const found = validate()
    // A half-typed date, time or number reads as empty, which would silently delete the saved one.
    for (const input of form.querySelectorAll('input')) {
      if (input.validity.badInput) found[input.name as keyof typeof found] = `Enter ${input.type === 'number' ? 'a number' : `the whole ${input.type}`}`
    }
    flushSync(() => setErrors(found))
    if (Object.keys(found).length) return focusFirstInvalid(form)
    busy.current = true
    try {
      await store.save('items', build())
      onClose()
    } catch {
      busy.current = false
      setFailed('Could not save. Check your connection and try again.')
    }
  }

  async function remove() {
    if (busy.current) return
    busy.current = true
    const logs = store.data.logs.filter(l => l.itemId === item.id)
    const saved = store.data.items.find(i => i.id === item.id)!
    try {
      await store.remove('items', item.id)
    } catch {
      busy.current = false
      setFailed('Could not delete. Check your connection and try again.')
      return
    }
    onClose()
    toast(`Deleted ${saved.title}`, () => {
      if (saved.areaId && !latest.current.areas.some(a => a.id === saved.areaId)) {
        return toast('Its subject was deleted, so it cannot come back.')
      }
      // The item first: a log cannot exist without it.
      store.save('items', saved)
        .then(() => Promise.all(logs.map(l => store.save('logs', l))))
        .catch(() => toast('Could not bring it back. Check your connection.'))
    })
  }

  const field = (key: Exclude<keyof typeof initial, 'days'>, label: string, type = 'text', extra = {}) => (
    <Field label={label} type={type} name={key} value={form[key]} error={errors[key]} onChange={e => set(key, e.target.value)} {...extra} />
  )
  const pair = (children: ReactNode) => <div className="college-pair">{children}</div>
  const kind = item.kind === 'quest' ? 'side quest' : item.kind

  return (
    <Sheet open onClose={close} title={`${isNew ? 'Add' : 'Edit'} ${kind}`}>
      <form className="college-form" onSubmit={submit} noValidate>
        {field('title', 'Title', 'text', { autoFocus: isNew })}
        {hasSubject && (
          <div className="field">
            <label htmlFor={subjectId}>Subject</label>
            <select id={subjectId} className="input" value={form.areaId} onChange={e => pickSubject(e.target.value)}
              aria-invalid={errors.areaId ? true : undefined} aria-describedby={errors.areaId ? `${subjectId}-error` : undefined}>
              <option value="">{needsSubject ? 'Pick a subject' : 'No subject'}</option>
              {subjects.map(a => <option key={a.id} value={a.id}>{a.subject?.code ? `${a.subject.code} ${a.name}` : a.name}</option>)}
            </select>
            {errors.areaId && <p className="field-error" id={`${subjectId}-error`}>{errors.areaId}</p>}
          </div>
        )}
        {fields.days && (
          <fieldset className="college-days" aria-describedby={errors.days ? daysError : undefined}>
            <legend>{fields.days}</legend>
            {/* Monday first; 0 is Sunday. */}
            {[1, 2, 3, 4, 5, 6, 0].map(day => (
              <label key={day}>
                <input type="checkbox" aria-label={DAYS[day]} aria-invalid={errors.days ? true : undefined} checked={form.days.includes(day)}
                  onChange={e => set('days', e.target.checked ? [...form.days, day] : form.days.filter(d => d !== day))} />
                <span aria-hidden="true">{DAYS[day].slice(0, 3)}</span>
              </label>
            ))}
            {errors.days && <p className="field-error" id={daysError}>{errors.days}</p>}
          </fieldset>
        )}
        {fields.date && !fields.days && pair(<>
          {field('date', fields.date, 'date')}
          {fields.endDate && field('endDate', fields.endDate, 'date')}
        </>)}
        {fields.time && pair(<>
          {field('time', fields.time, 'time')}
          {fields.endTime && field('endTime', fields.endTime, 'time')}
        </>)}
        {fields.place && field('place', fields.place)}
        {fields.days && fields.date && pair(<>
          {field('date', fields.date, 'date')}
          {fields.until && field('until', fields.until, 'date')}
        </>)}
        {fields.progress && (
          <fieldset className="college-progress">
            <legend>{fields.progress}</legend>
            {field('have', 'Have so far', 'number', { min: 0, inputMode: 'decimal' })}
            {field('target', 'Target', 'number', { min: 0, inputMode: 'decimal' })}
            {field('unit', 'Unit', 'text', { placeholder: 'pages' })}
          </fieldset>
        )}
        {fields.link && field('link', fields.link, 'url', { inputMode: 'url', autoCapitalize: 'none' })}
        {fields.note && (
          <div className="field">
            <label htmlFor={noteId}>{fields.note}</label>
            <textarea id={noteId} className="input" value={form.note} onChange={e => set('note', e.target.value)} />
          </div>
        )}
        {failed && <p className="field-error" role="alert">{failed}</p>}
        <div className="college-actions">
          {!isNew && <Button type="button" variant="danger" onClick={remove}>Delete</Button>}
          <Button type="submit" variant="solid">Save</Button>
        </div>
      </form>
    </Sheet>
  )
}
