import { useRef } from 'react'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type Item } from '../../data/types'
import { isUrgent } from '../../lib/attention'
import { daysBetween, minutesOf, toDateStr } from '../../lib/dates'
import { Button, Panel, Row, Stats, useLingering, useToast } from '../../ui'
import { bySoonest, dayInText, daysLeft } from '../college/parts'
import { Fold, ModulePage, useToggleDone } from '../shared/ItemList'
import MiniMonth from '../shared/MiniMonth'

// Lives on the page, not the goal, so Undo still sees the goal as it is now after it moves or goes.
function useAddToGoal(goals: Item[]) {
  const store = useStore()
  const toast = useToast()
  const latest = useRef(goals)
  latest.current = goals
  // The count already sent but maybe not yet back in the store, so quick presses all add up.
  const sent = useRef(new Map<string, { have: number; waiting: number }>())

  return function add(id: string, step: 1 | -1) {
    const goal = latest.current.find(i => i.id === id)
    if (!goal?.progress) return // deleted since: Undo must not bring it back
    const s = sent.current.get(id) ?? { have: 0, waiting: 0 }
    sent.current.set(id, s)
    s.have = Math.max(0, (s.waiting ? s.have : goal.progress.have) + step)
    s.waiting++
    store.save('items', { ...goal, progress: { ...goal.progress, have: s.have } }).then(
      () => { s.waiting--; if (step > 0) toast(`Added 1 to ${goal.title}`, () => add(id, -1)) },
      () => { s.waiting--; toast('Could not save. Check your connection.') },
    )
  }
}

type GoalProps = { item: Item; leaving: boolean; now: Date; onOpen: () => void; onAdd: () => void; onDone: () => void }

function Goal({ item, leaving, now, onOpen, onAdd, onDone }: GoalProps) {
  const { progress, date, source } = item
  const today = toDateStr(now)
  let due = ''
  if (date) {
    const last = item.endDate ?? date
    const time = last === date ? item.time : item.endTime
    const overdue = last < today || (last === today && time !== null && time < minutesOf(now))
    due = overdue ? `Overdue, was due ${dayInText(last, today)}` : `Due ${daysLeft(last, today).replace(/^T/, 't')}`
  }
  const reached = !!progress && progress.have >= progress.target
  const togo = progress ? progress.target - progress.have : 0
  const days = date ? daysBetween(today, item.endDate ?? date) + 1 : 0
  // Sums only: what is left, and what that is per day until the date.
  const pace = `${togo} to go${days > 1 ? `, about ${+(togo / days).toFixed(togo / days < 10 ? 1 : 0)} a day` : ''}`
  const count = progress && `${progress.have} of ${progress.target} ${progress.unit}`.trim()

  return (
    <li className={leaving ? 'life-goal is-done' : 'life-goal'}>
      <button type="button" className="life-goal-main" onClick={onOpen}>
        <span className="life-goal-title"><span className="strike">{item.title}</span></span>
        {due && <span className={isUrgent(item, now) ? 'life-urgent' : 'life-dim'}>{due}</span>}
      </button>
      {progress && (
        <>
          <p className="life-count">
            <strong>{progress.have}</strong> of {progress.target} {progress.unit}
          </p>
          <div className="life-bar" role="progressbar" aria-label={item.title}
            aria-valuemin={0} aria-valuemax={progress.target} aria-valuenow={Math.min(progress.have, progress.target)} aria-valuetext={count!}>
            <span style={{ transform: `scaleX(${Math.min(1, progress.have / progress.target)})` }} />
          </div>
          {!reached && <p className="life-dim">{pace}</p>}
        </>
      )}
      {source === 'user' && (
        <div className="life-actions">
          {progress && <Button type="button" onClick={onAdd} aria-label={`Add 1 to ${item.title}`}>+1</Button>}
          {(reached || !progress) && (
            <Button type="button" variant={reached ? 'solid' : 'quiet'} onClick={onDone} aria-label={`Mark ${item.title} done`}>
              Mark done
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

export default function GoalsPage() {
  const items = useVisibleItems().filter(i => i.module === 'goals').sort(bySoonest)
  // Here rather than in Goal, so Undo still sees the goal after its card has gone.
  const toggleDone = useToggleDone()
  const now = useNow()
  const add = useAddToGoal(items)
  const lingering = useLingering()
  const active = items.filter(i => !i.done || lingering.has(i.id))
  const done = items.filter(i => i.done && !lingering.has(i.id))

  return (
    <ModulePage title="Goals" add="Add goal" blank={() => newItem({ module: 'goals', kind: 'goal', title: '' })}
      side={<>
        {items.length > 0 && <Panel title="So far"><Stats list={[['In progress', active.length], ['Completed', done.length]]} /></Panel>}
        <MiniMonth items={active} now={now} />
      </>}>
      {open => (
        <Panel>
          {active.length > 0 && <ul className="life-goals open-list">{active.map(i => <Goal key={i.id} item={i} leaving={i.done} now={now} onOpen={() => open(i)} onAdd={() => add(i.id, 1)} onDone={() => toggleDone(i)} />)}</ul>}
          {!items.length && <p className="life-empty">Something you are counting towards goes here, such as problems solved or pages read.</p>}
          {items.length > 0 && !active.length && <p className="life-dim">No goals in progress.</p>}
          <Fold label="Completed" count={done.length}>
            <ul className="life-list">
              {done.map(i => (
                <li key={i.id}>
                  <Row title={i.title} done onOpen={() => open(i)}
                    meta={i.progress ? `${i.progress.have} of ${i.progress.target} ${i.progress.unit}` : undefined}
                    onToggle={i.source === 'user' ? () => toggleDone(i) : undefined} />
                </li>
              ))}
            </ul>
          </Fold>
        </Panel>
      )}
    </ModulePage>
  )
}
