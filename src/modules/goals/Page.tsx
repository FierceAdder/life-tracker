import { useRef, useState, type FormEvent } from 'react'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type DateStr, type Item } from '../../data/types'
import { isUrgent } from '../../lib/attention'
import { daysBetween, formatDay, minutesOf, toDateStr } from '../../lib/dates'
import { byAspect, detail, forecast, fraction, reached, togo, withCount } from '../../lib/goals'
import { Button, Panel, Row, Stats, useLingering, useToast } from '../../ui'
import { bySoonest, dayInText, daysLeft } from '../college/parts'
import { Fold, ModulePage, useToggleDone } from '../shared/ItemList'
import MiniMonth from '../shared/MiniMonth'
import Ring from './Ring'
import './goals.css'

// Lives on the page, not the goal, so Undo still sees the goal as it is now after it moves or goes.
function useAddToGoal(goals: Item[]) {
  const store = useStore()
  const toast = useToast()
  const latest = useRef(goals)
  latest.current = goals
  // The count already sent but maybe not yet back in the store, so quick presses all add up.
  const sent = useRef(new Map<string, { have: number; waiting: number }>())

  return function add(id: string, step: number, undoing = false) {
    const goal = latest.current.find(i => i.id === id)
    if (!goal?.progress) return // deleted since: Undo must not bring it back
    const s = sent.current.get(id) ?? { have: 0, waiting: 0 }
    sent.current.set(id, s)
    s.have = Math.max(0, (s.waiting ? s.have : goal.progress.have) + step)
    s.waiting++
    store.save('items', withCount(goal, s.have, toDateStr(new Date()))).then(
      () => { s.waiting--; if (!undoing) toast(step === 1 ? `Added 1 to ${goal.title}` : `Updated ${goal.title}`, () => add(id, -step, true)) },
      () => { s.waiting--; toast('Could not save. Check your connection.') },
    )
  }
}

type GoalProps = { item: Item; leaving: boolean; now: Date; onOpen: () => void; onAdd: (step: number) => void; onDone: () => void }

function Goal({ item, leaving, now, onOpen, onAdd, onDone }: GoalProps) {
  const { progress, date } = item
  const { from, steps, history } = detail(item)
  const today = toDateStr(now)
  const [typing, setTyping] = useState(false)
  let due = ''
  if (date) {
    const last = item.endDate ?? date
    const time = last === date ? item.time : item.endTime
    const overdue = last < today || (last === today && time !== null && time < minutesOf(now))
    due = overdue ? `Overdue, was due ${dayInText(last, today)}` : `Due ${daysLeft(last, today).replace(/^T/, 't')}`
  }
  const share = fraction(item)
  const full = reached(item)
  const left = togo(item)
  const days = date ? daysBetween(today, item.endDate ?? date) + 1 : 0
  // Sums only: what is left, what that is per day until the date, and where the last weeks lead.
  const pace = `${left} to go${days > 1 ? `, about ${+(left / days).toFixed(left / days < 10 ? 1 : 0)} a day` : ''}`
  const ends = forecast(item, today)
  const count = progress && `${progress.have} of ${progress.target} ${progress.unit}`.trim()

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const value = new FormData(e.currentTarget).get('count') as string
    setTyping(false)
    if (value !== '' && Number(value) >= 0 && Number(value) !== progress!.have) onAdd(Number(value) - progress!.have)
  }

  return (
    <li className={leaving ? 'life-goal is-done' : 'life-goal'}>
      <button type="button" className="life-goal-main" onClick={onOpen}>
        <span className="life-goal-title"><span className="strike">{item.title}</span></span>
        {due && <span className={isUrgent(item, now) ? 'life-urgent' : 'life-dim'}>{due}</span>}
      </button>
      {progress && (
        <p className="life-count">
          <strong>{progress.have}</strong> of {progress.target} {progress.unit}{from > 0 && <span className="life-dim">, from {from}</span>}
        </p>
      )}
      {share !== null && (
        <div className="life-bar" role="progressbar" aria-label={item.title} aria-valuemin={0} aria-valuemax={progress && !from ? progress.target : 100}
          aria-valuenow={progress && !from ? Math.min(progress.have, progress.target) : Math.round(share * 100)}
          aria-valuetext={count ?? `${steps.filter(s => s.done).length} of ${steps.length} steps`}>
          <span style={{ transform: `scaleX(${share})` }} />
        </div>
      )}
      {progress && !full && <p className="life-dim">{pace}{ends && <><br />At the pace of the last weeks: {formatDay(ends, today)}</>}</p>}
      {history.length > 2 && <Trend history={history} />}
      {steps.length > 0 && <Steps item={item} />}
      <div className="life-actions">
        {progress && (typing ? (
          <form className="goal-type" onSubmit={submit}>
            <input className="input" name="count" type="number" step="any" min={0} inputMode="decimal" autoFocus defaultValue={progress.have}
              aria-label={`New count for ${item.title}`} onFocus={e => e.target.select()} onKeyDown={e => { if (e.key === 'Escape') setTyping(false) }} />
            <Button type="submit" variant="solid">Save</Button>
          </form>
        ) : (
          <>
            <Button type="button" onClick={() => setTyping(true)} aria-label={`Update ${item.title}`}>Update</Button>
            {from <= progress.target && <Button type="button" onClick={() => onAdd(1)} aria-label={`Add 1 to ${item.title}`}>+1</Button>}
          </>
        ))}
        {(full || !progress) && (
          <Button type="button" variant={full ? 'solid' : 'quiet'} onClick={onDone} aria-label={`Mark ${item.title} done`}>
            Mark done
          </Button>
        )}
      </div>
    </li>
  )
}

function Steps({ item }: { item: Item }) {
  const store = useStore()
  const toast = useToast()
  const { steps } = detail(item)
  const toggle = (id: string) => {
    const now = store.data.items.find(i => i.id === item.id) ?? item
    const d = detail(now)
    store.save('items', { ...now, goal: { ...d, steps: d.steps.map(s => (s.id === id ? { ...s, done: !s.done } : s)) } })
      .catch(() => toast('Could not save. Check your connection.'))
  }
  return (
    <ul className="goal-steps" aria-label={`Steps for ${item.title}`}>
      {steps.map(s => <li key={s.id}><Row title={s.text} done={s.done} onToggle={() => toggle(s.id)} /></li>)}
    </ul>
  )
}

/** The count over time. The numbers are in the words beside it, so it is hidden from screen readers. */
function Trend({ history }: { history: { date: DateStr; have: number }[] }) {
  const last = history.slice(-60)
  const span = daysBetween(last[0].date, last.at(-1)!.date) || 1
  const [low, high] = [Math.min(...last.map(h => h.have)), Math.max(...last.map(h => h.have))]
  const points = last.map(h => `${((daysBetween(last[0].date, h.date) / span) * 100).toFixed(1)},${(27 - ((h.have - low) / (high - low || 1)) * 24).toFixed(1)}`)
  return (
    <svg className="goal-trend" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,30 ${points.join(' ')} 100,30`} /><polyline points={points.join(' ')} />
    </svg>
  )
}

export default function GoalsPage() {
  const items = useVisibleItems().filter(i => i.module === 'goals').sort(bySoonest)
  // Here rather than in Goal, so Undo still sees the goal after its card has gone.
  const toggleDone = useToggleDone()
  const now = useNow()
  const add = useAddToGoal(items)
  const lingering = useLingering()
  const [only, setOnly] = useState<string | null>(null)
  const active = items.filter(i => !i.done || lingering.has(i.id))
  const done = items.filter(i => i.done && !lingering.has(i.id))
  const parts = byAspect(items)
  const named = parts.some(p => p.aspect)
  // The part looked at can vanish when its last goal is moved or deleted.
  const picked = parts.some(p => p.aspect === only) ? only : null
  const groups = byAspect(active).filter(g => picked === null || g.aspect === picked)

  return (
    <ModulePage title="Goals" add="Add goal" blank={() => newItem({ module: 'goals', kind: 'goal', title: '', goal: { aspect: picked ?? '', from: 0, steps: [], history: [] } })}
      side={<>
        {items.length > 0 && <Panel title="So far"><Stats list={[['In progress', active.length], ['Completed', done.length]]} /></Panel>}
        <MiniMonth items={active} now={now} />
      </>}>
      {open => (
        <>
          {named && (
            <div className="goal-parts" role="group" aria-label="Show one part of your life">
              {parts.map(p => {
                const left = p.goals.filter(g => !g.done).length
                const name = p.aspect || 'Other'
                return (
                  <button key={p.aspect} type="button" className="goal-part" aria-pressed={picked === p.aspect} onClick={() => setOnly(picked === p.aspect ? null : p.aspect)}>
                    <Ring share={p.share} />
                    <span><strong>{name}</strong><span className="life-dim">{left ? `${left} in progress` : 'All done'}</span></span>
                  </button>
                )
              })}
            </div>
          )}
          {groups.length > 0 && <div className="goal-groups">{groups.map(g => (
            <Panel key={g.aspect} title={named ? g.aspect || 'Other' : undefined}>
              <ul className="life-goals open-list">{g.goals.map(i => <Goal key={i.id} item={i} leaving={i.done} now={now} onOpen={() => open(i)} onAdd={n => add(i.id, n)} onDone={() => toggleDone(i)} />)}</ul>
            </Panel>
          ))}</div>}
          {!items.length && <Panel><p className="life-empty">Something you are counting towards goes here, such as problems solved, money saved or a course with steps. Sort goals by part of life to see each on its own.</p></Panel>}
          {items.length > 0 && !groups.length && <Panel><p className="life-dim">No goals in progress.</p></Panel>}
          {done.length > 0 && (
            <Panel>
              <Fold label="Completed" count={done.length}>
                <ul className="life-list">
                  {done.map(i => (
                    <li key={i.id}>
                      <Row title={i.title} done onOpen={() => open(i)}
                        meta={i.progress && `${i.progress.have} of ${i.progress.target} ${i.progress.unit}`} onToggle={() => toggleDone(i)} />
                    </li>
                  ))}
                </ul>
              </Fold>
            </Panel>
          )}
        </>
      )}
    </ModulePage>
  )
}
