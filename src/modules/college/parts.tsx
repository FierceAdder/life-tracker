// Pieces the College page and the subject page share.
import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLatestData, useStore } from '../../data/StoreContext'
import { newId, type Area, type Item } from '../../data/types'
import { daysBetween, formatDay, formatTime, minutesOf, toDateStr } from '../../lib/dates'
import { endMinute, type Occurrence } from '../../lib/occurrences'
import { Button, Field, linger, Row, Sheet, useToast } from '../../ui'

/** After a failed submit, once its errors are on screen. */
export const focusFirstInvalid = (form: HTMLElement) => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()

/** "today" and "tomorrow" read better in the middle of a sentence; weekdays and dates keep their capital. */
export const dayInText = (date: string, today: string) => formatDay(date, today).replace(/^(Today|Tomorrow|Yesterday)$/, d => d.toLowerCase())

export function daysLeft(date: string, today: string): string {
  const n = daysBetween(today, date)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`
}

export function isPast(item: Item, now: Date): boolean {
  return !!item.date && daysBetween(toDateStr(now), item.date) * 1440 + endMinute(item, item.date) <= minutesOf(now)
}

/** Soonest first; no time means the end of that day, no date means last. */
export const bySoonest = (a: Item, b: Item) =>
  (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.time ?? 1440) - (b.time ?? 1440)

/** The short code where space is tight, still read out as the full name. */
export function SubjectName({ area, suffix = '' }: { area: Area; suffix?: string }) {
  const code = area.subject?.code
  if (!code) return <>{area.name}{suffix}</>
  return <><span aria-hidden="true">{code}{suffix}</span><span className="sr-only">{area.name}{suffix}</span></>
}

type RowProps = { item: Item; subject?: Area; onOpen: (item: Item) => void }

/** An assignment or exam, saying in words when it is due. Colour only repeats what the words say. */
export function DueRow({ item, subject, onOpen }: RowProps) {
  const store = useStore()
  const latest = useLatestData()
  const toast = useToast()
  const now = new Date()
  const today = toDateStr(now)
  const exam = item.kind === 'exam'
  const clock = item.time === null ? '' : ` ${formatTime(item.time)}`

  let when = exam ? 'No date yet' : 'No due date'
  let urgent = false
  if (item.date) {
    const days = daysBetween(today, item.date)
    const over = exam ? isPast(item, now) : days < 0 || (days === 0 && item.time !== null && item.time < minutesOf(now))
    urgent = !item.done && days <= 1 && !(exam && over)
    if (exam) when = `${daysLeft(item.date, today)}, ${formatDay(item.date, today)}${clock}`
    else if (item.done) when = `Was due ${dayInText(item.date, today)}`
    else when = `${over ? 'Overdue, was due' : 'Due'} ${dayInText(item.date, today)}${clock}`
    // "Tomorrow, Tomorrow" says the same thing twice.
    if (exam && days >= -1 && days <= 1) when = `${daysLeft(item.date, today)}${clock}`
  }

  const toggle = () => {
    if (!item.done) linger(item.id)
    store.save('items', { ...item, done: !item.done }).then(
      () => toast(item.done ? 'Marked not done' : 'Marked done', () => {
        // Only `done` goes back, and only if the item is still there: it may have been changed or deleted since.
        const current = latest.current.items.find(i => i.id === item.id)
        if (current) store.save('items', { ...current, done: item.done }).catch(() => toast('Could not undo. Check your connection.'))
      }),
      () => toast('Could not save. Check your connection.'),
    )
  }

  return (
    <li>
      <Row
        title={item.title}
        meta={subject ? <span className="college-meta"><span><SubjectName area={subject} suffix={exam ? ' exam' : ''} /></span><span>{when}</span></span> : when}
        urgent={urgent}
        done={item.done}
        onToggle={!exam && item.source === 'user' ? toggle : undefined}
        onOpen={() => onOpen(item)}
      />
    </li>
  )
}

type ClassProps = { occurrence: Occurrence; onClose: () => void; onEdit: (item: Item) => void }

/** What can be done with one date of a weekly class. */
export function ClassSheet({ occurrence: { item, date, time, endTime, status }, onClose, onEdit }: ClassProps) {
  const store = useStore()
  const latest = useLatestData()
  const toast = useToast()
  const id = `${item.id}:${date}`
  const cancelled = status === 'cancelled'
  const today = toDateStr(new Date())
  const area = store.data.areas.find(a => a.id === item.areaId)
  // A toast is narrow: say the short code when the class is named after its subject.
  const short = (area?.name === item.title && area.subject?.code) || item.title

  // Closing comes first: a toast cannot be pressed while a sheet is open.
  const flip = () => {
    onClose()
    const before = store.data.logs.find(l => l.id === id)
    const failed = () => toast('Could not save. Check your connection.')
    if (cancelled) {
      store.remove('logs', id).catch(failed)
      return
    }
    store.save('logs', { id, itemId: item.id, date, status: 'cancelled' }).then(
      () => toast(`Cancelled ${short} on ${dayInText(date, today)}`, () => {
        if (!latest.current.items.some(i => i.id === item.id)) return
        // Attendance may already have marked this day: put that back rather than dropping it.
        ;(before ? store.save('logs', before) : store.remove('logs', id)).catch(failed)
      }),
      failed,
    )
  }

  const edit = () => {
    // Close before opening the editor, so it hands focus back to the class that was pressed.
    flushSync(onClose)
    onEdit(item)
  }

  return (
    <Sheet open onClose={onClose} title={item.title}>
      <p>{[formatDay(date, today), time !== null && formatTime(time), endTime !== null && `to ${formatTime(endTime)}`].filter(Boolean).join(' ')}</p>
      {(cancelled || item.place) && <p className="college-dim">{cancelled ? 'Cancelled' : item.place}</p>}
      <div className="college-actions">
        {item.source === 'user' && <Button type="button" onClick={edit}>Edit all classes</Button>}
        <Button type="button" variant="solid" onClick={flip}>{cancelled ? 'Restore this class' : 'Cancel this class'}</Button>
      </div>
    </Sheet>
  )
}

/** Add a subject (no `subject`) or change one. */
export function SubjectSheet({ subject, onClose }: { subject?: Area; onClose: () => void }) {
  const store = useStore()
  const [id] = useState(() => subject?.id ?? newId())
  const [name, setName] = useState(subject?.name ?? '')
  const [semester, setSemester] = useState(String(subject?.subject?.semester ?? store.data.profile.currentSemester))
  const [code, setCode] = useState(subject?.subject?.code ?? '')
  const [credits, setCredits] = useState(String(subject?.subject?.credits ?? ''))
  const [errors, setErrors] = useState<{ name?: string; semester?: string; credits?: string }>({})
  const [failed, setFailed] = useState('')
  const busy = useRef(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    const form = e.currentTarget as HTMLElement
    const found: typeof errors = {}
    if (!name.trim()) found.name = 'Add a name'
    if (!Number.isInteger(Number(semester)) || Number(semester) < 1) found.semester = 'Use a whole number, 1 or more'
    if (!credits || !(Number(credits) >= 0)) found.credits = 'Add the credits, or 0 for a non-credit subject'
    flushSync(() => setErrors(found))
    if (Object.keys(found).length) return focusFirstInvalid(form)
    busy.current = true
    try {
      await store.save('areas', {
        id, module: 'college', name: name.trim(), hidden: subject?.hidden ?? false,
        subject: { grade: null, ...subject?.subject, semester: Number(semester), credits: Number(credits), code: code.trim() || undefined },
      })
      // Weekly classes are named after their subject, so they follow a rename.
      if (subject && subject.name !== name.trim()) {
        const named = store.data.items.filter(i => i.areaId === id && i.kind === 'class' && i.title === subject.name)
        await Promise.all(named.map(i => store.save('items', { ...i, title: name.trim() })))
      }
      onClose()
    } catch {
      busy.current = false
      setFailed('Could not save. Check your connection and try again.')
    }
  }

  return (
    <Sheet open ask onClose={onClose} title={subject ? 'Edit subject' : 'Add subject'}>
      <form className="college-form" onSubmit={submit} noValidate>
        <Field label="Name" value={name} error={errors.name} onChange={e => setName(e.target.value)} autoFocus={!subject} autoComplete="off" />
        <Field label="Short name or code" value={code} maxLength={12} onChange={e => setCode(e.target.value)} autoComplete="off" />
        <div className="college-pair">
          <Field label="Semester" type="number" min={1} inputMode="numeric" value={semester} error={errors.semester} onChange={e => setSemester(e.target.value)} />
          <Field label="Credits" type="number" min={0} inputMode="decimal" value={credits} error={errors.credits} onChange={e => setCredits(e.target.value)} />
        </div>
        {failed && <p className="field-error" role="alert">{failed}</p>}
        <div className="college-actions"><Button type="submit" variant="solid">Save</Button></div>
      </form>
    </Sheet>
  )
}
