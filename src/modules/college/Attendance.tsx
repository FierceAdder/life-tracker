import { useState } from 'react'
import { Link } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { Area, DateStr, Item, ItemLog, LogStatus, Semester } from '../../data/types'
import { subjectAttendance } from '../../lib/attendance'
import { formatDay, formatTime, toDateStr } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { Button, Panel, useToast } from '../../ui'
import { plural } from './Grades'
import './college-marks.css'

type Mark = 'attended' | Extract<LogStatus, 'missed' | 'cancelled'>
const MARKS: [Mark, string][] = [['attended', 'Attended'], ['missed', 'Missed'], ['cancelled', 'Cancelled']]

// Asks the attendance rule about one day, so this screen never decides by itself which classes have been held.
const isHeld = (area: Area, item: Item, date: DateStr, now: Date) =>
  subjectAttendance(area, [item], [], { number: 0, start: date, end: date, manual: null }, now, 0).attended > 0

function dayName(date: DateStr, today: DateStr) {
  const name = formatDay(date, today)
  if (name === 'Today' || name === 'Yesterday') return name
  return `${new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })} ${name}`
}

export default function Attendance({ areaId }: { areaId: string }) {
  const store = useStore()
  const toast = useToast()
  const { profile, areas, items, logs } = store.data
  const area = areas.find(a => a.id === areaId && a.module === 'college')
  if (!profile.attendance.on || !area?.subject) return null

  const number = area.subject.semester
  const semester: Semester = profile.semesters.find(s => s.number === number) ?? { number, start: null, end: null, manual: null }
  const target = profile.attendance.target
  const now = new Date()
  const today = toDateStr(now)
  const own = items.filter(i => i.areaId === areaId && i.kind === 'class')
  const result = subjectAttendance(area, own, logs, semester, now, target)
  const marks = new Map(logs.map(l => [l.id, l.status]))

  const first = semester.start ?? own.reduce((min, i) => (i.date && i.date < min ? i.date : min), today)
  const past = occurrences(own, logs, first, semester.end && semester.end < today ? semester.end : today)
    .filter(o => isHeld(area, o.item, o.date, now))
    .reverse()
  const held = past.filter(o => o.status !== 'cancelled').length
  // Only known when the semester has an end.
  const left = semester.end && semester.end >= today
    ? occurrences(own, logs, first > today ? first : today, semester.end)
      .filter(o => o.status !== 'cancelled' && !isHeld(area, o.item, o.date, now)).length
    : semester.end ? 0 : null

  let sentence: string
  let detail = ''
  if (result.percent === null) sentence = 'No classes held yet'
  else if (left === 0 && semester.end! < today) sentence = 'This semester has ended'
  else if (result.mustAttend === null) sentence = `You can no longer reach ${target}%`
  else if (result.mustAttend > 0 && left !== null && result.mustAttend > left) {
    sentence = `You can no longer reach ${target}%`
    detail = `${result.mustAttend} more in a row are needed, and ${left ? `only ${plural(left, 'class is', 'classes are')}` : 'no classes are'} left this semester.`
  } else if (result.mustAttend > 0) {
    sentence = `Attend the next ${result.mustAttend === 1 ? 'class' : `${result.mustAttend} classes`} to reach ${target}%`
  } else if (result.canMiss > 0) sentence = `You can miss ${result.canMiss} more`
  else sentence = `Miss the next class and you drop below ${target}%`
  const below = result.mustAttend !== 0

  async function mark(item: Item, date: DateStr, value: Mark) {
    const id = `${item.id}:${date}`
    try {
      if (value === 'attended') await store.remove('logs', id)
      else await store.save('logs', { id, itemId: item.id, date, status: value })
    } catch {
      toast('Could not save that class. Try again.')
    }
  }

  return (
    <Panel title="Attendance">
      <p className="college-verdict">{sentence}</p>
      {detail && <p>{detail}</p>}
      {result.percent !== null && (
        <>
          <p className="college-facts">
            <strong>{result.percent}% attended</strong>
            <span>{result.attended} of {plural(held, 'class', 'classes')}</span>
            <span>{below ? `Below your ${target}% target` : `Target ${target}%`}</span>
          </p>
          <div className="college-meter" aria-hidden="true">
            <span style={{ transform: `scaleX(${result.percent! / 100})` }} />
            <i style={{ left: `${target}%` }} />
          </div>
        </>
      )}
      {!semester.start && (
        <p className="college-note">
          Semester {number} has no start date, so classes count from their first date, holidays before the start included.{' '}
          <Link to="/settings">Set the dates</Link>
        </p>
      )}
      <NoClassesToday />
      {past.length > 0 && (
        <ul className="college-list college-classes">
          {past.map(o => {
            const id = `${o.item.id}:${o.date}`
            const status = marks.get(id)
            const value: Mark = status === 'missed' || status === 'cancelled' ? status : 'attended'
            return (
              <li key={id}>
                <fieldset className="college-class">
                  <legend>{dayName(o.date, today)}{o.item.time !== null && `, ${formatTime(o.item.time)}`}</legend>
                  {MARKS.map(([key, label]) => (
                    <label key={key} className="college-mark">
                      <input type="radio" name={`${areaId}-${id}`} checked={value === key} onChange={() => mark(o.item, o.date, key)} />
                      {label}
                    </label>
                  ))}
                </fieldset>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/** Marks every class today, in every subject, as cancelled. */
export function NoClassesToday() {
  const store = useStore()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const { profile, items, logs } = store.data
  const today = toDateStr(new Date())
  const todays = occurrences(items.filter(i => i.module === 'college' && i.kind === 'class'), logs, today, today)
  if (!profile.attendance.on || !profile.modules.includes('college') || !todays.length) return null

  async function cancel() {
    const changes = todays.filter(o => o.status !== 'cancelled').map(o => {
      const id = `${o.item.id}:${today}`
      return { id, before: logs.find(l => l.id === id), after: { id, itemId: o.item.id, date: today, status: 'cancelled' } as ItemLog }
    })
    const undo = async () => {
      try {
        for (const { id, before } of changes) await (before ? store.save('logs', before) : store.remove('logs', id))
      } catch {
        toast('Could not undo. Check today’s classes.')
      }
    }
    setBusy(true)
    try {
      for (const { after } of changes) await store.save('logs', after)
      toast(`${plural(changes.length, 'class', 'classes')} marked cancelled`, () => void undo())
    } catch {
      toast('Could not mark every class. Try again, or undo.', () => void undo())
    }
    setBusy(false)
  }

  return (
    <Button className="college-none" onClick={cancel} disabled={busy || todays.every(o => o.status === 'cancelled')}>
      No classes today
    </Button>
  )
}
