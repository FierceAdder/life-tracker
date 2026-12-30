import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type Area, type Item, type ItemKind } from '../../data/types'
import { addDays, formatDay, formatTime, minutesOf, toDateStr } from '../../lib/dates'
import { endMinute, occurrences, type Occurrence } from '../../lib/occurrences'
import { Button, Panel, Row, Sheet, useLingering, useToast } from '../../ui'
import Attendance from './Attendance'
import Marks from './Marks'
import ItemEditor, { cleanUrl } from './ItemEditor'
import { bySoonest, ClassSheet, DueRow, isPast, SubjectSheet } from './parts'
import './college.css'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const times = (start: number | null, end: number | null) =>
  start === null ? '' : end === null ? formatTime(start) : `${formatTime(start)} to ${formatTime(end)}`

export default function SubjectPage() {
  const { id } = useParams()
  const { data } = useStore()
  const area = data.areas.find(a => a.id === id && a.module === 'college')
  if (!area) {
    return (
      <div className="college-page">
        <h1>This subject does not exist</h1>
        <p><Link className="college-back" to="/m/college">Back to College</Link></p>
      </div>
    )
  }
  // Keyed so an open sheet never carries over to another subject.
  return <Subject key={area.id} area={area} />
}

function Subject({ area }: { area: Area }) {
  const store = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const items = useVisibleItems().filter(i => i.areaId === area.id)
  const [editing, setEditing] = useState<Item | null>(null)
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null)
  const [picked, setPicked] = useState<Occurrence | null>(null)
  const now = new Date()
  const today = toDateStr(now)

  const of = (kind: ItemKind) => items.filter(i => i.kind === kind).sort(bySoonest)
  const classes = of('class')
  const exams = of('exam')
  const assignments = of('assignment')
  const resources = of('resource')
  const lingering = useLingering()
  const finished = assignments.filter(a => a.done && !lingering.has(a.id))
  const pastExams = exams.filter(e => isPast(e, now))

  // Cancelled dates before the next class stay listed, so they can be restored.
  const coming = occurrences(classes, store.data.logs, today, addDays(today, 120))
    .filter(o => o.date > today || endMinute(o.item, o.date) > minutesOf(now))
  const next = coming.findIndex(o => o.status !== 'cancelled')
  const shown = next < 0 ? coming.slice(0, 3) : coming.slice(0, next + 1)

  const add = (kind: ItemKind, label: string) => (
    <Button type="button" aria-label={`Add ${kind}`}
      onClick={() => setEditing(newItem({ module: 'college', kind, areaId: area.id, title: kind === 'class' ? area.name : '' }))}>
      {label}
    </Button>
  )
  const dueList = (rows: Item[], open = false) => <ul className={open ? 'college-list open-list' : 'college-list'}>{rows.map(i => <DueRow key={i.id} item={i} onOpen={setEditing} />)}</ul>

  // Counted from every saved item, so nothing that goes is left out of the warning.
  const doomed = store.data.items.filter(i => i.areaId === area.id)
  const count = (kind: ItemKind) => doomed.filter(i => i.kind === kind).length
  const known: [number, string, string][] = [
    [count('class'), 'class', 'classes'],
    [count('assignment'), 'assignment', 'assignments'],
    [count('exam'), 'exam', 'exams'],
    [count('resource'), 'resource', 'resources'],
  ]
  known.push([doomed.length - known.reduce((n, k) => n + k[0], 0), 'other item', 'other items'])
  const parts = known.filter(k => k[0] > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
  const warning = parts.length
    ? `Its ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} ${doomed.length === 1 ? 'goes' : 'go'} too.`
    : 'It has nothing in it yet.'

  // Leaving first: the subject goes from the screen at once, and only a toast outlives this page if it comes back.
  function destroy() {
    navigate('/m/college')
    store.remove('areas', area.id).catch(() => toast(`Could not delete ${area.name}. Check your connection.`))
  }

  return (
    <div className="college-page">
      <header className="college-head">
        <Link className="college-back" to="/m/college">College</Link>
        <h1>{area.name}</h1>
        {area.subject?.code && <p className="college-dim">{area.subject.code}</p>}
        <p className="college-dim">
          Semester {area.subject?.semester}, {area.subject?.credits ? `${area.subject.credits} ${area.subject.credits === 1 ? 'credit' : 'credits'}` : 'non-credit'}
        </p>
        <div className="college-head-actions">
          <Button type="button" onClick={() => setSheet('edit')}>Edit subject</Button>
          <Button type="button" variant="danger" onClick={() => setSheet('delete')}>Delete subject</Button>
        </div>
      </header>

      <div className="college-columns">
        <div className="college-column">
          <Panel title="Next class">
            {shown.length ? (
              <ul className="college-list">
                {shown.map(o => (
                  <li key={`${o.item.id}:${o.date}`} className={o.status === 'cancelled' ? 'is-cancelled' : undefined}>
                    <Row title={`${formatDay(o.date, today)} ${times(o.time, o.endTime)}`}
                      meta={o.status === 'cancelled' ? 'Cancelled' : o.item.place} onOpen={() => setPicked(o)} />
                  </li>
                ))}
              </ul>
            ) : <p className="college-dim">No class coming up.</p>}
          </Panel>

          <Panel title="Assignments" action={add('assignment', 'Add')}>
            {assignments.length > finished.length
              ? dueList(assignments.filter(a => !finished.includes(a)), true)
              : <p className="college-dim">Nothing to hand in.</p>}
            {finished.length > 0 && (
              <details className="college-fold">
                <summary>Finished ({finished.length})</summary>
                {dueList(finished)}
              </details>
            )}
          </Panel>

          <Panel title="Exams" action={add('exam', 'Add')}>
            {exams.length > pastExams.length
              ? dueList(exams.filter(e => !pastExams.includes(e)))
              : <p className="college-dim">No exams coming up.</p>}
            {pastExams.length > 0 && (
              <details className="college-fold">
                <summary>Past ({pastExams.length})</summary>
                {dueList(pastExams)}
              </details>
            )}
          </Panel>
        </div>

        <div className="college-column">
          <Marks area={area} />

          <Panel title="Resources" action={add('resource', 'Add')}>
            {resources.length ? (
              <ul className="college-list">
                {resources.map(r => {
                  const url = cleanUrl(r.url)
                  return (
                    <li key={r.id} className="college-line">
                      <div className="college-resource">
                        {url ? <a href={url} target="_blank" rel="noopener noreferrer">{r.title}</a> : <span>{r.title}</span>}
                        {r.note && <span className="college-dim college-note">{r.note}</span>}
                      </div>
                      <Button type="button" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}>Edit</Button>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="college-dim">Keep links to notes and books here.</p>}
          </Panel>

          <Panel title="Weekly classes" action={add('class', 'Add')}>
            {classes.length ? (
              <ul className="college-list">
                {classes.map(c => (
                  <li key={c.id}>
                    <Row title={`${c.repeat?.days.map(d => DAYS[d]).join(', ') ?? ''} ${times(c.time, c.endTime)}`}
                      meta={c.place} onOpen={() => setEditing(c)} />
                  </li>
                ))}
              </ul>
            ) : <p className="college-dim">No weekly classes yet.</p>}
          </Panel>

          <Attendance areaId={area.id} />
        </div>
      </div>

      {sheet === 'edit' && <SubjectSheet subject={area} onClose={() => setSheet(null)} />}
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={`Delete ${area.name}?`}>
        <p>{warning} This cannot be undone.</p>
        <div className="college-actions">
          <Button type="button" autoFocus onClick={() => setSheet(null)}>Keep it</Button>
          <Button type="button" variant="danger" onClick={destroy}>Delete {area.name}</Button>
        </div>
      </Sheet>
      {picked && <ClassSheet occurrence={picked} onClose={() => setPicked(null)} onEdit={setEditing} />}
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
