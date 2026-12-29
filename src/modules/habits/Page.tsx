import { useState } from 'react'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type DateStr, type Item } from '../../data/types'
import { addDays, toDateStr, weekday } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { Button, Panel, useToast } from '../../ui'
import ItemEditor from '../college/ItemEditor'
import '../shared/shared.css'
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
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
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
