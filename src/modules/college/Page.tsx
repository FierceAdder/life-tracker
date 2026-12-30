import { useState } from 'react'
import { Link } from 'react-router'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type Area, type Item } from '../../data/types'
import TimetableUpload from '../../features/timetable/TimetableUpload'
import { addDays, formatDay, formatTime, toDateStr } from '../../lib/dates'
import { occurrences, type Occurrence } from '../../lib/occurrences'
import { Button, Panel, useLingering } from '../../ui'
import Grades from './Grades'
import ItemEditor from './ItemEditor'
import { bySoonest, ClassSheet, DueRow, isPast, SubjectName, SubjectSheet } from './parts'
import './college.css'

export default function CollegePage() {
  const { data } = useStore()
  const items = useVisibleItems().filter(i => i.module === 'college')
  const [editing, setEditing] = useState<Item | null>(null)
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<Occurrence | null>(null)
  const now = new Date()
  const today = toDateStr(now)

  const subjects = data.areas.filter(a => a.module === 'college' && !a.hidden)
  const lingering = useLingering()
  const areaOf = (id: string | null) => subjects.find(s => s.id === id)
  const due = items
    .filter(i => (i.kind === 'assignment' && (!i.done || lingering.has(i.id))) || (i.kind === 'exam' && !isPast(i, now)))
    .sort(bySoonest)
  const week = occurrences(items.filter(i => i.kind === 'class'), data.logs, today, addDays(today, 6))
  const days = [...new Set(week.map(o => o.date))]

  const current = subjects.filter(s => s.subject?.semester === data.profile.currentSemester)
  const others = [...new Set(subjects.map(s => s.subject?.semester ?? 0))]
    .filter(n => n !== data.profile.currentSemester)
    .sort((a, b) => b - a)

  const list = (rows: Area[]) => (
    <ul className="college-subjects">
      {rows.map(s => {
        const open = items.filter(i => i.areaId === s.id && i.kind === 'assignment' && !i.done).length
        return (
          <li key={s.id}>
            <Link to={`/subject/${s.id}`}>
              <span className="college-name">{s.name}</span>
              {s.subject?.code && <span className="college-dim">{s.subject.code}</span>}
              <span className="college-dim">{s.subject?.credits ? `${s.subject.credits} ${s.subject.credits === 1 ? 'credit' : 'credits'}` : 'Non-credit'}</span>
              {open > 0 && <span className="college-dim">{open} to do</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )

  const add = (kind: 'assignment' | 'exam') => (
    <Button type="button" onClick={() => setEditing(newItem({ module: 'college', kind, title: '' }))}>Add {kind}</Button>
  )
  const duePanel = (
    <Panel title="What is due" action={<div className="college-add">{add('assignment')}{add('exam')}</div>}>
      {due.length
        ? <ul className="college-list open-list">{due.map(i => <DueRow key={i.id} item={i} subject={areaOf(i.areaId)} onOpen={setEditing} />)}</ul>
        : <p className="college-dim">No assignments or exams are waiting.</p>}
    </Panel>
  )

  return (
    <div className="college-page">
      <h1>College</h1>

      <div className={subjects.length ? 'cols college-cols' : undefined}>
        <div className="cols-main">
          {subjects.length ? <>
          {duePanel}

          <Panel title="This week's classes">
            {days.length ? (
              <div className="college-week">
                {days.map(date => (
                  <div key={date} className="college-day">
                    <h3>{formatDay(date, today)}</h3>
                    <ul className="college-list">
                      {week.filter(o => o.date === date).map(o => {
                        const area = areaOf(o.item.areaId)
                        const cancelled = o.status === 'cancelled'
                        return (
                          <li key={o.item.id}>
                            <button type="button" className={cancelled ? 'college-class is-cancelled' : 'college-class'} onClick={() => setPicked(o)}>
                              <span className="college-time">{o.time === null ? 'All day' : formatTime(o.time)}</span>{' '}
                              <span className="college-name">
                                {area && o.item.title === area.name ? <SubjectName area={area} /> : o.item.title}
                              </span>{' '}
                              <span className="college-dim">{cancelled ? 'Cancelled' : o.item.place}</span>
                              <span className="sr-only">, {formatDay(date, today)}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            ) : <p className="college-dim">No classes in the next 7 days.</p>}
          </Panel>

          <Panel title="Subjects" action={<Button type="button" onClick={() => setAdding(true)}>Add subject</Button>}>
            {current.length ? list(current) : <p className="college-dim">No subjects in semester {data.profile.currentSemester} yet.</p>}
            {others.length > 0 && (
              <details className="college-fold">
                <summary>Other semesters</summary>
                {others.map(n => (
                  <div key={n}>
                    <h3>Semester {n}</h3>
                    {list(subjects.filter(s => (s.subject?.semester ?? 0) === n))}
                  </div>
                ))}
              </details>
            )}
          </Panel>
          </> : <p className="college-intro">Start with your subjects. Upload your timetable, or add one yourself.</p>}

      {/* One upload in one place: the first subject it saves must not replace it and lose the draft. */}
      <div className={subjects.length ? undefined : 'college-columns'}>
        <TimetableUpload />
        {!subjects.length && (
          <Panel title="One at a time">
            <p className="college-dim">Name, semester and credits are all it needs.</p>
            <Button type="button" variant="solid" className="college-start" onClick={() => setAdding(true)}>Add a subject</Button>
          </Panel>
        )}
      </div>
        </div>
        {subjects.length > 0 && <div className="cols-side"><Grades /></div>}
      </div>
      {!subjects.length && due.length > 0 && duePanel}

      {adding && <SubjectSheet onClose={() => setAdding(false)} />}
      {picked && <ClassSheet occurrence={picked} onClose={() => setPicked(null)} onEdit={setEditing} />}
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
