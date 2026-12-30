import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, useSearchParams } from 'react-router'
import { dayInText } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useStore } from '../../data/StoreContext'
import { newId, type DateStr, type Plan, type PlanTask } from '../../data/types'
import { addDays, daysBetween, formatDay, toDateStr } from '../../lib/dates'
import { dayTasks, isDone, moveToToday, planEnd, planProgress, shiftPlan, taskKind, type TaskKind } from '../../lib/plans'
import { Button, Field, Panel, Row, Sheet, Stats } from '../../ui'
import { focusFirstInvalid } from '../college/parts'
import Ring from '../goals/Ring'
import { Fold, holdFocus } from '../shared/ItemList'
import ImportPlan from './ImportPlan'
import { usePlanActions, where } from './parts'
import './plans.css'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function PlansPage() {
  const [params] = useSearchParams()
  return params.has('import') ? <ImportPlan /> : <Plans />
}

const share = (plan: Plan, today: DateStr) => {
  const { done, total } = planProgress(plan, today)
  return total ? done / total : null
}

function Plans() {
  const [params, setParams] = useSearchParams()
  const { plans, items } = useStore().data
  const { change } = usePlanActions()
  const now = useNow()
  const today = toDateStr(now)
  const running = plans.filter(p => !p.ended)
  const away = plans.filter(p => p.ended)
  const plan = running.find(p => p.id === params.get('plan')) ?? running[0]

  return (
    <div className="life-page">
      <header className="life-head">
        <h1>Plans</h1>
        <Link className="btn btn-solid plan-import" to="/m/plans?import=1">Import a plan</Link>
      </header>
      {running.length > 1 && (
        <div className="plan-tiles" role="group" aria-label="Choose a plan">
          {running.map(p => (
            <button key={p.id} type="button" className="plan-tile" aria-pressed={p === plan} onClick={() => setParams({ plan: p.id })}>
              <Ring share={share(p, today)} />
              <span><strong>{p.title}</strong><span className="life-dim">{where(p, today)}</span></span>
            </button>
          ))}
        </div>
      )}
      {plan ? <OnePlan key={plan.id} plan={plan} today={today} goalKept={items.some(i => i.id === plan.goalId)} />
        : <Panel><p className="life-empty">{away.length ? 'No plan is running.' : 'Plans you import show their daily tasks here.'}</p></Panel>}
      {away.length > 0 && (
        <Panel>
          <Fold label="Put away" count={away.length}>
            <ul className="life-list">
              {away.map(p => (
                <li key={p.id} className="plan-away">
                  <Row title={p.title} />
                  <Button type="button" aria-label={`Bring back ${p.title}`} onClick={() => change(p.id, x => ({ ...x, ended: false }), 'Plan brought back')}>Bring back</Button>
                </li>
              ))}
            </ul>
          </Fold>
        </Panel>
      )}
    </div>
  )
}

function OnePlan({ plan, today, goalKept }: { plan: Plan; today: DateStr; goalKept: boolean }) {
  const { change, tick } = usePlanActions()
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<PlanTask | 'new' | 'plan' | null>(null)
  const shown = addDays(today, offset)
  const future = offset > 0
  const { windows, late, any } = dayTasks(plan, today)
  const day = dayTasks(plan, shown).today
  const end = planEnd(plan)
  const { done, total } = planProgress(plan, today)
  const owed = late.filter(t => !t.done.length)
  const behind = owed.length ? daysBetween(owed[0].to!, today) : 0
  const parts = [...new Set(plan.tasks.map(t => t.part))]
  const dueToday = dayTasks(plan, today).today

  const row = (task: PlanTask, { date = today, meta, urgent, ticks = true, extra }: { date?: DateStr; meta?: string; urgent?: boolean; ticks?: boolean; extra?: React.ReactNode } = {}) => (
    <li key={task.id}>
      <Row title={task.text} meta={meta} urgent={urgent} done={isDone(task, date)} onOpen={() => setEditing(task)}
        onToggle={ticks ? () => tick(plan, task, date) : undefined} />
      {task.note && <p className="plan-note"><Linked text={task.note} /></p>}
      {extra}
    </li>
  )

  return (
    <>
      <div className="plan-head">
        <Ring share={total ? done / total : null} />
        <div>
          <h2>{plan.title}</h2>
          {plan.goal && <p>{goalKept ? <Link className="plan-link" to="/m/goals">{plan.goal}</Link> : plan.goal}</p>}
          <p className="life-dim">{where(plan, today)}{end && today >= plan.start && today <= end && `, ends ${dayInText(end, today)}`}</p>
        </div>
        <div className="plan-head-actions">
          <Button type="button" onClick={() => setEditing('new')}>Add a task</Button>
          <Button type="button" onClick={() => setEditing('plan')}>Edit plan</Button>
        </div>
      </div>
      <div className="cols">
        <div className="cols-main life-box" tabIndex={-1}>
          <Panel title={formatDay(shown, today)} action={
            <div className="plan-moves">
              <Button type="button" aria-label="Previous day" onClick={() => setOffset(offset - 1)}>‹</Button>
              {offset !== 0 && <Button type="button" aria-label="Back to today" onClick={() => setOffset(0)}>Today</Button>}
              <Button type="button" aria-label="Next day" onClick={() => setOffset(offset + 1)}>›</Button>
            </div>
          }>
            {day.length ? <ul className="plan-rows">{day.map(t => row(t, { date: shown, ticks: !future }))}</ul>
              : <p className="life-dim">Nothing planned on this day.</p>}
          </Panel>
          {windows.length > 0 && (
            <Panel title="Within a period">
              <ul className="plan-rows">
                {windows.map(t => {
                  const left = daysBetween(today, t.to!)
                  return row(t, {
                    meta: `Until ${dayInText(t.to!, today)}${left > 1 ? `, ${left} days left` : ''}`,
                    urgent: left <= 1 && !isDone(t, today),
                  })
                })}
              </ul>
            </Panel>
          )}
          {late.length > 0 && (
            <Panel title="Left over">
              <ul className="plan-rows">
                {late.map(t => row(t, {
                  meta: `${taskKind(t) === 'day' ? 'Was planned for' : 'Was due by'} ${dayInText(t.to!, today).replace('Yesterday', 'yesterday')}`,
                  extra: !t.done.length && (
                    <Button type="button" aria-label={`Move to today: ${t.text}`}
                      onClick={() => { holdFocus(); change(plan.id, p => moveToToday(p, t.id, today), 'Moved to today') }}>Move to today</Button>
                  ),
                }))}
              </ul>
              {behind > 0 && (
                <div className="plan-shift">
                  <Button type="button" onClick={() => { holdFocus(); change(plan.id, p => shiftPlan(p, behind, today), 'Plan moved') }}>Move the rest of the plan</Button>
                  <p className="life-dim">Moves all that is not done {behind === 1 ? '1 day' : `${behind} days`} later, so the oldest lands on today.</p>
                </div>
              )}
            </Panel>
          )}
          {any.length > 0 && <Panel title="No date"><ul className="plan-rows">{any.map(t => row(t))}</ul></Panel>}
          <Panel title="The whole plan">
            {!plan.tasks.length && <p className="life-dim">No tasks yet.</p>}
            {parts.map(part => {
              const tasks = plan.tasks.filter(t => t.part === part)
              // An open-ended repeat counts to the end of the whole plan, not of this part.
              const count = planProgress({ ...plan, tasks: tasks.map(t => (t.weekdays.length && !t.to ? { ...t, to: end ?? today } : t)) }, today)
              return (
                <details key={part} className="life-fold" open={parts.length === 1}>
                  <summary>{part || (parts.length > 1 ? 'Other' : 'All tasks')} ({count.done} of {count.total} done)</summary>
                  <ul className="plan-rows">
                    {tasks.map(t => row(t, { meta: inWords(t, today), ticks: !t.weekdays.length || dueToday.includes(t) }))}
                  </ul>
                </details>
              )
            })}
          </Panel>
        </div>
        <div className="cols-side">
          <Panel title="So far">
            <Stats list={[['Done', done], ['Left', total - done], ['Days to go', end ? Math.max(0, daysBetween(today, end)) : '–']]} />
          </Panel>
          {end && <DayByDay plan={plan} end={end} today={today} />}
        </div>
      </div>
      {editing === 'plan' ? <PlanSheet plan={plan} today={today} onClose={() => setEditing(null)} />
        : editing && <TaskSheet plan={plan} task={editing === 'new' ? null : editing} today={today} onClose={() => setEditing(null)} />}
    </>
  )
}

function inWords(t: PlanTask, today: DateStr): string {
  const on = (d: DateStr) => dayInText(d, today)
  const kind = taskKind(t)
  if (kind === 'any') return 'No date'
  if (kind === 'day') return formatDay(t.to!, today)
  if (kind === 'window') return t.from ? `${formatDay(t.from, today)} to ${on(t.to!)}` : `Until ${on(t.to!)}`
  const days = t.weekdays.length === 7 ? 'Every day' : t.weekdays.map(d => DAYS[d]).join(', ')
  return t.to ? `${days} until ${on(t.to)}` : days
}

/** One square a day, brighter the more of that day's tasks are done. */
function DayByDay({ plan, end, today }: { plan: Plan; end: DateStr; today: DateStr }) {
  // shortcut: at most a year of squares, page them if plans run longer
  const days = Array.from({ length: Math.min(366, Math.max(0, daysBetween(plan.start, end) + 1)) }, (_, i) => {
    const date = addDays(plan.start, i)
    // By planned date, so a task ticked late still counts for its own day.
    const tasks = plan.tasks.filter(t => (t.weekdays.length ? dayTasks(plan, date).today.includes(t) : taskKind(t) === 'day' && t.to === date))
    return { date, total: tasks.length, done: tasks.filter(t => isDone(t, date)).length }
  })
  return (
    <Panel title="Day by day">
      <ol className="plan-heat">
        {days.map(d => {
          const words = `${formatDay(d.date, today)}: ${d.total ? `${d.done} of ${d.total} done` : 'nothing planned'}`
          return (
            <li key={d.date} title={words} className={[!d.total && 'is-empty', d.date === today && 'is-today'].filter(Boolean).join(' ') || undefined}
              style={d.done ? { background: `rgb(255 255 255 / ${0.25 + 0.75 * (d.done / d.total)})` } : undefined}>
              <span className="sr-only">{words}</span>
            </li>
          )
        })}
      </ol>
      <p className="life-dim">The brighter a day, the more of it is done.</p>
    </Panel>
  )
}

/** A note with its http(s) addresses made into links; everything else stays text. */
function Linked({ text }: { text: string }) {
  // Odd places are the addresses. Punctuation at the end belongs to the sentence.
  return text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/).map((part, i) =>
    i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part)
}

const KINDS: [TaskKind, string][] = [['day', 'On a day'], ['window', 'Within a period'], ['repeat', 'On weekdays'], ['any', 'No date']]

function TaskSheet({ plan, task, today, onClose }: { plan: Plan; task: PlanTask | null; today: DateStr; onClose: () => void }) {
  const { change } = usePlanActions()
  const [kind, setKind] = useState<TaskKind>(task ? taskKind(task) : 'day')
  const [weekdays, setWeekdays] = useState(task?.weekdays ?? [])
  const [errors, setErrors] = useState<{ text?: string; weekdays?: string; from?: string; to?: string }>({})

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const get = (name: string) => ((form.get(name) as string | null) ?? '').trim()
    const text = get('text')
    const from = kind === 'any' ? null : get('from') || null
    const to = kind === 'any' ? null : kind === 'day' ? from : get('to') || null
    const found: typeof errors = {}
    if (!text) found.text = 'Say what the task is'
    if (kind === 'repeat' && !weekdays.length) found.weekdays = 'Choose at least one weekday'
    if (kind !== 'any' && !from) found.from = 'Choose the date'
    if (kind === 'window' && !to) found.to = 'Choose the last day'
    if (from && to && to < from) found.to = 'The last day is before the first'
    const el = e.currentTarget
    flushSync(() => setErrors(found))
    if (Object.keys(found).length) return focusFirstInvalid(el)
    const patch = { text, note: get('note'), from, to, weekdays: kind === 'repeat' ? [...weekdays].sort() : [] }
    onClose()
    if (!task) return change(plan.id, p => ({ ...p, tasks: [...p.tasks, { id: newId(), part: '', done: [], ...patch }] }), 'Task added')
    change(plan.id, p => ({
      ...p, tasks: p.tasks.map(t => (t.id !== task.id ? t : { ...t, ...patch, done: patch.weekdays.length ? t.done : t.done.slice(-1) })),
    }), 'Task saved')
  }

  return (
    <Sheet open ask onClose={onClose} title={task ? 'Edit task' : 'Add a task'}>
      <form className="plan-form" onSubmit={submit} noValidate>
        <Field label="Task" name="text" error={errors.text} defaultValue={task?.text} />
        <label>Note<textarea className="input" name="note" defaultValue={task?.note} /></label>
        <label>When
          <select className="input" value={kind} onChange={e => setKind(e.target.value as TaskKind)}>
            {KINDS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        {kind === 'repeat' && (
          <div className="plan-weekdays" role="group" aria-label="Weekdays">
            {DAYS.map((name, d) => (
              <Button key={name} type="button" aria-invalid={errors.weekdays ? true : undefined} aria-describedby={errors.weekdays ? 'plan-weekdays-error' : undefined} aria-pressed={weekdays.includes(d)}
                onClick={() => setWeekdays(w => (w.includes(d) ? w.filter(x => x !== d) : [...w, d]))}>{name}</Button>
            ))}
            {errors.weekdays && <p className="field-error" id="plan-weekdays-error">{errors.weekdays}</p>}
          </div>
        )}
        {kind !== 'any' && <Field label={kind === 'day' ? 'Day' : 'From'} name="from" type="date" error={errors.from} defaultValue={task?.from ?? today} />}
        {(kind === 'window' || kind === 'repeat') && (
          <Field label={kind === 'repeat' ? 'Until (optional)' : 'Until'} name="to" type="date" error={errors.to} defaultValue={task?.to ?? ''} />
        )}
        <div className="plan-form-actions">
          {task && (
            <Button type="button" variant="danger" onClick={() => {
              onClose()
              change(plan.id, p => ({ ...p, tasks: p.tasks.filter(t => t.id !== task.id) }), 'Task deleted')
            }}>Delete task</Button>
          )}
          <Button type="submit" variant="solid">Save</Button>
        </div>
      </form>
    </Sheet>
  )
}

function PlanSheet({ plan, today, onClose }: { plan: Plan; today: DateStr; onClose: () => void }) {
  const { change, drop } = usePlanActions()

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = (form.get('title') as string).trim() || plan.title
    const goal = (form.get('goal') as string).trim()
    const start = (form.get('start') as string) || plan.start
    onClose()
    change(plan.id, p => {
      const days = daysBetween(p.start, start)
      return { ...(days ? shiftPlan(p, days, today) : p), title, goal, start }
    }, 'Plan saved')
  }

  return (
    <Sheet open ask onClose={onClose} title="Edit plan">
      <form className="plan-form" onSubmit={submit}>
        <Field label="Name" name="title" defaultValue={plan.title} />
        <Field label="Goal" name="goal" defaultValue={plan.goal} />
        <Field label="Start date" name="start" type="date" defaultValue={plan.start} />
        <p className="life-dim">Changing the start moves everything not done by the same number of days.</p>
        <div className="plan-form-actions">
          <Button type="button" variant="danger" onClick={() => { onClose(); drop(plan.id) }}>Delete plan</Button>
          <Button type="button" onClick={() => { onClose(); change(plan.id, p => ({ ...p, ended: true }), 'Plan put away') }}>Put away</Button>
          <Button type="submit" variant="solid">Save</Button>
        </div>
      </form>
    </Sheet>
  )
}
