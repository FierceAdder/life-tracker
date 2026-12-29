import { useState, type CSSProperties } from 'react'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type DateStr, type Item } from '../../data/types'
import { addDays, toDateStr, weekday } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { habitDays, streak } from '../../lib/habits'
import { Button, Panel, Stats, useToast } from '../../ui'
import ItemEditor from '../college/ItemEditor'
import '../shared/shared.css'
import HabitsCard from './Card'
import '../../app/Dashboard/dash.css'
import './habits.css'

const SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const spoken = (date: DateStr) => new Date(`${date}T12:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

export default function HabitsPage() {
  const items = useVisibleItems().filter(i => i.module === 'habits' && i.kind === 'habit')
  const [editing, setEditing] = useState<Item | null>(null)
  const today = toDateStr(useNow())
  // Oldest first, so on a phone the two rows of seven line up by weekday.
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13))
  const add = () => setEditing(newItem({ module: 'habits', kind: 'habit', title: '' }))

  return (
    <div className="habits-page">
      <header className="life-head">
        <h1>Habits</h1>
        <Button type="button" variant="solid" onClick={add}>Add habit</Button>
      </header>
      <div className="cols">
      <div className="cols-main">
      <Panel title="Last 14 days">
        {items.length ? (
          <>
            <p className="habits-key">
              <span><i className="habits-mark is-done" aria-hidden="true" />Done</span>
              <span><i className="habits-mark is-planned" aria-hidden="true" />Planned</span>
              <span><i className="habits-mark" aria-hidden="true" />Not planned</span>
            </p>
            <ul className="habits-list">
              {items.map(item => <Habit key={item.id} item={item} days={days} onOpen={() => setEditing(item)} />)}
            </ul>
          </>
        ) : <p className="habits-empty">No habits yet. Add one and choose the days you plan it.</p>}
      </Panel>
      {items.length > 0 && <HalfYear items={items} today={today} />}
      </div>
      {items.length > 0 && (
        <div className="cols-side">
          <Panel title="Today"><div className="dash habits-today"><HabitsCard /></div></Panel>
          <Runs items={items} today={today} />
        </div>
      )}
      </div>
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

const WEEKS = 26

/** Half a year of days, a column a week: the brighter, the more of that day's plan was done. */
function HalfYear({ items, today }: { items: Item[]; today: DateStr }) {
  const { logs } = useStore().data
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const days = habitDays(items, logs, addDays(monday, (1 - WEEKS) * 7), WEEKS * 7)
  const past = days.filter(d => d.date <= today && d.planned)
  const full = past.filter(d => d.done === d.planned).length
  const label = `Last ${WEEKS} weeks: everything planned was done on ${full} of ${past.length} days.`
  return (
    <Panel title="Half a year">
      <div className="habits-year" role="img" aria-label={label}>
        {days.map(d => (
          <i key={d.date} className={d.date > today ? 'is-ahead' : d.planned ? '' : 'is-free'}
            title={d.date > today ? undefined : `${spoken(d.date)}: ${d.planned ? `${d.done} of ${d.planned}` : 'nothing planned'}`}
            style={{ '--done': d.planned ? d.done / d.planned : 0 } as CSSProperties} />
        ))}
      </div>
      <p className="habits-count">{label}</p>
    </Panel>
  )
}

function Runs({ items, today }: { items: Item[]; today: DateStr }) {
  const { logs } = useStore().data
  const days = habitDays(items, logs, addDays(today, -29), 30)
  const [done, planned] = [days.reduce((n, d) => n + d.done, 0), days.reduce((n, d) => n + d.planned, 0)]
  const runs = items.map(item => ({ item, run: streak(item, logs, today) })).sort((a, b) => b.run - a.run)
  return (
    <Panel title="In a row">
      <ul className="habits-runs">
        {runs.map(({ item, run }) => <li key={item.id}><span>{item.title}</span><strong>{run}</strong></li>)}
      </ul>
      <Stats list={[['Done in 30 days', done], ['Planned', planned]]} />
    </Panel>
  )
}

function Habit({ item, days, onOpen }: { item: Item; days: DateStr[]; onOpen: () => void }) {
  const store = useStore()
  const toast = useToast()
  const planned = new Map(occurrences([item], store.data.logs, days[0], days[13]).map(o => [o.date, o.status]))
  const done = [...planned.values()].filter(s => s === 'done').length

  const toggle = (date: DateStr) => {
    const id = `${item.id}:${date}`
    const change = planned.get(date) === 'done'
      ? store.remove('logs', id)
      : store.save('logs', { id, itemId: item.id, date, status: 'done' })
    change.catch(() => toast('Could not save. Try again.'))
  }

  return (
    <li className="habits-habit">
      <div>
        <h3><button type="button" className="habits-title" onClick={onOpen}>{item.title}</button></h3>
        <p className="habits-count">{done} of {planned.size} planned {planned.size === 1 ? 'day' : 'days'}</p>
      </div>
      <ol className="habits-days" aria-label={`${item.title}, last 14 days`}>
        {days.map((date, i) => {
          const isDone = planned.get(date) === 'done'
          const face = (mark: string) => (
            <>
              <span aria-hidden="true">{SHORT[weekday(date)]}</span>
              <i className={`habits-mark ${mark}`} aria-hidden="true" />
            </>
          )
          return (
            <li key={date} className={i === 13 ? 'is-today' : undefined}>
              {planned.has(date) ? (
                <button type="button" className="habits-day" aria-pressed={isDone} title={spoken(date)}
                  aria-label={`${item.title}, ${spoken(date)}`} onClick={() => toggle(date)}>
                  {face(isDone ? 'is-done' : 'is-planned')}
                </button>
              ) : (
                <span className="habits-day" title={spoken(date)}>
                  {face('')}
                  <span className="sr-only">{spoken(date)}: not planned</span>
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </li>
  )
}
