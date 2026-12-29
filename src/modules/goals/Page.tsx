import { useRef } from 'react'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type Item } from '../../data/types'
import { isUrgent } from '../../lib/attention'
import { minutesOf, toDateStr } from '../../lib/dates'
import { Button, Panel, Row, useToast } from '../../ui'
import { bySoonest, dayInText, daysLeft } from '../college/parts'
import { Fold, ModulePage, useToggleDone } from '../shared/ItemList'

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

type GoalProps = { item: Item; now: Date; onOpen: () => void; onAdd: () => void; onDone: () => void }

function Goal({ item, now, onOpen, onAdd, onDone }: GoalProps) {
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
  const count = progress && `${progress.have} of ${progress.target} ${progress.unit}`.trim()

  return (
    <li className="life-goal">
      <button type="button" className="life-goal-main" onClick={onOpen}>
        <span className="life-goal-title">{item.title}</span>
        {due && <span className={isUrgent(item, now) ? 'life-urgent' : 'life-dim'}>{due}</span>}
      </button>
      {progress && (
        <>
          <p className="life-count">
            <strong>{progress.have}</strong> of {progress.target} {progress.unit}
          </p>
          <div className="life-bar" role="progressbar" aria-label={item.title}
            aria-valuemin={0} aria-valuemax={progress.target} aria-valuenow={Math.min(progress.have, progress.target)} aria-valuetext={count!}>
            <span style={{ width: `${Math.min(100, (progress.have / progress.target) * 100)}%` }} />
          </div>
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
  const active = items.filter(i => !i.done)
  const done = items.filter(i => i.done)

  return (
    <ModulePage title="Goals" add="Add goal" blank={() => newItem({ module: 'goals', kind: 'goal', title: '' })}>
      {open => (
        <Panel>
          {active.length > 0 && <ul className="life-goals">{active.map(i => <Goal key={i.id} item={i} now={now} onOpen={() => open(i)} onAdd={() => add(i.id, 1)} onDone={() => toggleDone(i)} />)}</ul>}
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
