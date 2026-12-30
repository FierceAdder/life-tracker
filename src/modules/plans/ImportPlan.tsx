// Read any plan from a document, check it, save it. Nothing is saved before Save.
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { newId, newItem, type DateStr, type Plan, type PlanTask } from '../../data/types'
import { addDays, daysBetween, toDateStr, weekday } from '../../lib/dates'
import { fromDraft, planEnd, taskKind, tooBig, type PlanDraft, type TaskKind } from '../../lib/plans'
import { Button, Field, Panel, useToast } from '../../ui'
import { useUnsaved } from '../shared/useUnsaved'
import '../../features/timetable/timetable.css'
import '../gym/gym.css'
import './import.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const USUAL = ['Study', 'Career', 'Fitness', 'Health', 'Money', 'Skills', 'Personal']
const MAX_BYTES = 5 * 1024 * 1024
const ERRORS: Record<string, string> = {
  not_plan: "We couldn't find a plan in that. Try a clearer copy, or paste the text.",
  unsupported: 'Use a PDF, Word (.docx), Excel (.xlsx), CSV, text file or photo. Or paste the text.',
  too_large: 'That file is over 5 MB. Try a smaller one, or paste the text.',
  unavailable: 'Reading plans is not available. Check that Claude Code is installed and signed in.',
  failed: "Couldn't read that. Try again, or paste the text.",
}

type Row = PlanTask & { kind: TaskKind; include: boolean }
type Draft = { title: string; goal: string; target: string; unit: string; byDay: number | null }

// A year still being typed reads as 0002, which is not a date to plan by.
const ok = (d: DateStr | null): d is DateStr => !!d && d >= '2000-01-01'
const short = (d: DateStr, start: DateStr) =>
  `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}${d.slice(0, 4) === start.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`}`
const long = (d: DateStr, start: DateStr) => `${DAYS[weekday(d)].slice(0, 3)} ${short(d, start)}`

function when(t: Row, start: DateStr): string {
  if (t.kind === 'repeat') {
    if (!t.weekdays.length) return 'No weekdays picked'
    const days = t.weekdays.length === 7 ? 'Every day' : WEEK.filter(n => t.weekdays.includes(n)).map(n => DAYS[n].slice(0, 3)).join(', ')
    return `${days}${ok(t.from) && t.from > start ? ` from ${short(t.from, start)}` : ''}${ok(t.to) ? ` until ${short(t.to, start)}` : ''}`
  }
  if (t.kind === 'day') return ok(t.from) ? long(t.from, start) : 'Date not set'
  if (t.kind === 'window') return ok(t.from) && ok(t.to) ? `${short(t.from, start)} to ${short(t.to, start)}` : 'Date not set'
  return 'No date'
}

function problem(t: Row): string {
  if (!t.text.trim()) return 'A task has no text.'
  const name = `“${t.text.trim().slice(0, 40)}”`
  if (t.kind === 'repeat' && !t.weekdays.length) return `Pick the weekdays for ${name}.`
  const needs = t.kind === 'day' ? [t.from] : t.kind === 'window' ? [t.from, t.to] : []
  if (needs.some(d => !ok(d)) || (t.kind === 'repeat' && [t.from, t.to].some(d => d && !ok(d)))) return `${name} needs a full date.`
  if ((t.kind === 'window' || t.kind === 'repeat') && t.from && t.to && t.to < t.from) return `${name} ends before it starts.`
  return ''
}

const toTask = ({ kind, include: _, ...t }: Row): PlanTask => ({
  ...t, text: t.text.trim(), note: t.note.trim(),
  from: kind === 'any' ? null : t.from,
  to: kind === 'any' ? null : kind === 'day' ? t.from : t.to,
  weekdays: kind === 'repeat' ? t.weekdays : [],
})

interface TaskProps { t: Row; open: boolean; start: DateStr; onChange: (id: string, patch: Partial<Row>) => void; onOpen: (id: string) => void }
// Memoised, so typing in one of 500 tasks redraws only that one.
const Task = memo(function Task({ t, open, start, onChange, onOpen }: TaskProps) {
  const label = t.text.trim() || 'new task'
  const set = (patch: Partial<Row>) => onChange(t.id, patch)
  const kind = (k: TaskKind) => {
    const from = t.from ?? start
    set({ kind: k, ...(k === 'day' || k === 'repeat' ? { from } : k === 'window' ? { from, to: t.to && t.to > from ? t.to : addDays(from, 6) } : {}) })
  }
  const date = (key: 'from' | 'to', name: string) =>
    <Field label={name} type="date" value={t[key] ?? ''} onChange={e => set({ [key]: e.target.value || null })} />
  return (
    <li className={t.include ? 'plan-task' : 'plan-task is-off'}>
      <label className="plan-include">
        <input type="checkbox" checked={t.include} aria-label={`Include ${label}`} onChange={e => set({ include: e.target.checked })} />
      </label>
      <div className="plan-what">
        <input className="input" value={t.text} aria-label="Task" autoFocus={!t.text} onChange={e => set({ text: e.target.value })} />
        <small>{when(t, start)}</small>
      </div>
      <Button aria-label={`Edit ${label}`} aria-expanded={open} onClick={() => onOpen(open ? '' : t.id)}>{open ? 'Done' : 'Edit'}</Button>
      {open && (
        <div className="plan-edit">
          <label className="field">
            <span>When</span>
            <select className="input" value={t.kind} onChange={e => kind(e.target.value as TaskKind)}>
              <option value="day">On a day</option>
              <option value="window">Within a period</option>
              <option value="repeat">On weekdays</option>
              <option value="any">No date</option>
            </select>
          </label>
          {t.kind === 'day' && date('from', 'Date')}
          {t.kind === 'window' && <>{date('from', 'From')}{date('to', 'To')}</>}
          {t.kind === 'repeat' && (
            <>
              <div className="plan-days" role="group" aria-label="Weekdays">
                {WEEK.map(n => (
                  <Button key={n} aria-label={DAYS[n]} aria-pressed={t.weekdays.includes(n)}
                    onClick={() => set({ weekdays: t.weekdays.includes(n) ? t.weekdays.filter(w => w !== n) : [...t.weekdays, n] })}>{DAYS[n].slice(0, 2)}</Button>
                ))}
              </div>
              {date('from', 'From')}{date('to', 'Until (optional)')}
            </>
          )}
          <label className="field plan-note">
            <span>Note</span>
            <textarea className="input" rows={2} value={t.note} onChange={e => set({ note: e.target.value })} />
          </label>
        </div>
      )}
    </li>
  )
})

export default function ImportPlan() {
  const { data, save, remove } = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const today = toDateStr(new Date())
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [pasted, setPasted] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  useUnsaved(!!draft)
  const [printed, setPrinted] = useState(false)
  const [monday, setMonday] = useState(false)
  const [start, setStart] = useState('')
  const [base, setBase] = useState(today) // the last whole start date; task dates are counted from it
  const [rows, setRows] = useState<Row[]>([])
  const [open, setOpen] = useState('')
  const [addGoal, setAddGoal] = useState(true)
  const [aspect, setAspect] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  // One pair of ids for each plan read, so saving again after a failure writes the same rows.
  const ids = useRef({ plan: '', goal: '', goalSaved: false })
  // The reader runs on the laptop only, so from a phone over Wi-Fi the file is not even sent.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  useEffect(() => () => request.current?.abort(), [])
  const change = useCallback((id: string, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...patch } : r))), [])

  async function read(file: Blob) {
    if (file.size > MAX_BYTES) return setError(ERRORS.too_large)
    const controller = new AbortController()
    request.current = controller
    setError('')
    setReading(true)
    let answer: PlanDraft | { error: string }
    try {
      const res = await fetch('/api/plan', { method: 'POST', body: file, signal: controller.signal })
      answer = await res.json().catch(() => ({ error: 'unavailable' }))
    } catch {
      answer = { error: 'failed' }
    }
    if (controller.signal.aborted) return
    setReading(false)
    if ('error' in answer) return setError(ERRORS[answer.error] ?? ERRORS.failed)
    const first = answer.start ?? (answer.startsMonday ? addDays(today, (8 - weekday(today)) % 7) : today)
    const { goal } = answer
    ids.current = { plan: newId(), goal: newId(), goalSaved: false }
    setDraft({ title: answer.title, goal: goal?.text ?? '', target: goal?.target?.toString() ?? '', unit: goal?.unit ?? '', byDay: goal?.byDay ?? null })
    setRows(fromDraft(answer, '', first).tasks.map(t => ({ ...t, kind: taskKind(t), include: true })))
    setPrinted(!!answer.start)
    setMonday(answer.startsMonday)
    setStart(first)
    setBase(first)
    setOpen('')
    setAddGoal(true)
    setAspect('')
    setFailed(false)
  }

  if (reading) {
    return (
      <div className="gym-page">
        <h1>Import a plan</h1>
        <Panel title="Reading your plan">
          <p role="status">A long plan can take a few minutes.</p>
          <progress className="tt-progress" aria-label="Reading" />
          <div className="tt-actions"><Button onClick={() => { request.current?.abort(); setReading(false) }}>Cancel</Button></div>
        </Panel>
      </div>
    )
  }

  if (!draft) {
    return (
      <div className="gym-page">
        <Link className="gym-back" to="/m/plans">Back to plans</Link>
        <h1>Import a plan</h1>
        {local ? (
          <div className="gym-import">
            <Panel title="From a document">
              <p className="tt-note">A PDF, Word, Excel, CSV or text file, or a photo. You check everything before it is saved. The file is sent to Claude through your own login and is not kept.</p>
              <label className="tt-file">
                <span>Plan file</span>
                <input type="file" className="input" accept=".pdf,.docx,.xlsx,.csv,.txt,.md,.jpg,.jpeg,.png,.webp,.heic,.heif"
                  onChange={e => { const file = e.target.files?.[0]; if (file) void read(file) }} />
              </label>
              {error && <p className="tt-error" role="alert">{error}</p>}
            </Panel>
            <Panel title="Or paste it">
              <label className="tt-file">
                <span>A chat answer, a message or cells from a spreadsheet</span>
                <textarea className="input" rows={8} value={pasted} onChange={e => setPasted(e.target.value)}
                  placeholder={'Week 1\nMonday: read chapter 1\nBy Friday: finish the exercises'} />
              </label>
              <div className="tt-actions"><Button variant="solid" disabled={!pasted.trim()} onClick={() => void read(new Blob([pasted]))}>Read it</Button></div>
            </Panel>
          </div>
        ) : <Panel><p>Reading a plan works on the laptop for now.</p></Panel>}
      </div>
    )
  }

  const edit = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })
  function changeStart(value: string) {
    setStart(value)
    if (!ok(value)) return
    const by = daysBetween(base, value)
    const move = (d: DateStr | null) => (ok(d) ? addDays(d, by) : d)
    setRows(rs => rs.map(r => ({ ...r, from: move(r.from), to: move(r.to) })))
    setBase(value)
  }
  const add = (part: string) =>
    setRows(rs => [...rs, { id: newId(), text: '', note: '', part, from: null, to: null, weekdays: [], done: [], kind: 'any', include: true }])

  const goalsOn = data.profile.modules.includes('goals')
  const goal = draft.goal.trim()
  const makeGoal = goalsOn && addGoal && !!goal
  const kept = rows.filter(r => r.include)
  const plan: Plan = {
    id: ids.current.plan, title: draft.title.trim(), goal, goalId: makeGoal ? ids.current.goal : null, start, ended: false, tasks: kept.map(toTask),
  }
  const blocked = !plan.title ? 'Give the plan a name.'
    : !ok(start) ? 'Pick a start date.'
    : !kept.length ? 'No task is left to save.'
    : kept.map(problem).find(Boolean)
    || (makeGoal && draft.target && !(Number(draft.target) > 0) ? 'The goal target must be above 0.' : '')
    || (tooBig(plan) ? 'This plan is too big to save. Untick some tasks.' : '')
  const end = planEnd(plan)
  const groups = new Map<string, Row[]>()
  for (const r of rows) groups.get(r.part)?.push(r) ?? groups.set(r.part, [r])
  const aspects = [...new Set([...data.items.map(i => i.goal?.aspect ?? '').filter(Boolean), ...USUAL])]

  async function confirm(draft: Draft) {
    setSaving(true)
    setFailed(false)
    try {
      if (makeGoal) {
        const target = Number(draft.target)
        await save('items', newItem({
          id: ids.current.goal, module: 'goals', kind: 'goal', title: goal,
          date: draft.byDay === null ? null : addDays(start, draft.byDay - 1),
          progress: draft.target ? { have: 0, target, unit: draft.unit.trim() } : null,
          goal: { aspect: aspect.trim(), from: 0, steps: [], history: draft.target ? [{ date: today, have: 0 }] : [] },
        }))
        ids.current.goalSaved = true
      } else if (ids.current.goalSaved) {
        // Unticked after a save that got only as far as the goal.
        await remove('items', ids.current.goal)
        ids.current.goalSaved = false
      }
      await save('plans', plan)
      toast('Plan saved')
      navigate(`/m/plans?plan=${plan.id}`, { replace: true })
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <div className="gym-page">
      <h1>Check your plan</h1>
      <div className="gym-import">
        <Panel title="Plan">
          <Field label="Name" value={draft.title} maxLength={80} onChange={e => edit({ title: e.target.value })} />
          <Field label="Start date" type="date" value={start} onChange={e => changeStart(e.target.value)} />
          {monday && ok(start) && weekday(start) !== 1 && <p>This plan counts in weeks from a Monday, so its weekdays will not line up.</p>}
          <p className="gym-dim">{end ? `Last day: ${long(end, base)}` : 'No last day.'}</p>
          {printed && ok(start) && start < today && (
            <div className="tt-actions"><Button onClick={() => changeStart(today)}>Start today instead</Button></div>
          )}
        </Panel>
        <Panel title="Goal">
          <Field label="Goal (optional)" value={draft.goal} onChange={e => edit({ goal: e.target.value })} />
          {goal && (
            <>
              <div className="plan-pair">
                <Field label="Target number (optional)" type="number" min={0} step="any" inputMode="decimal" value={draft.target} onChange={e => edit({ target: e.target.value })} />
                <Field label="Unit (optional)" value={draft.unit} maxLength={24} onChange={e => edit({ unit: e.target.value })} />
              </div>
              {goalsOn && (
                <>
                  <label className="gym-check"><input type="checkbox" checked={addGoal} onChange={e => setAddGoal(e.target.checked)} /> Also add it to Goals</label>
                  {addGoal && (
                    <>
                      <Field label="Part of your life (optional)" list="plan-aspects" maxLength={24} value={aspect} onChange={e => setAspect(e.target.value)} />
                      <datalist id="plan-aspects">{aspects.map(a => <option key={a} value={a} />)}</datalist>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </Panel>
      </div>
      <Panel title="Tasks">
        {[...groups].map(([part, list], i) => (
          <details key={part} className="plan-group" open={i === 0}>
            <summary>{part || 'Tasks'} ({list.filter(r => r.include).length})</summary>
            <ul className="plan-tasks">
              {list.map(t => <Task key={t.id} t={t} open={open === t.id} start={base} onChange={change} onOpen={setOpen} />)}
            </ul>
            <Button aria-label={part ? `Add a task to ${part}` : undefined} onClick={() => add(part)}>Add a task</Button>
          </details>
        ))}
        {!rows.length && <Button onClick={() => add('')}>Add a task</Button>}
      </Panel>
      <Panel title="Save">
        {blocked && <p role="status">{blocked}</p>}
        {failed && <p className="tt-error" role="alert">Not everything was saved. Check your connection and press Save again; nothing will be added twice.</p>}
        <div className="tt-actions">
          <Button variant="solid" disabled={!!blocked || saving} onClick={() => void confirm(draft)}>Save</Button>
          <Button disabled={saving} onClick={() => { if (window.confirm('Discard this plan?')) setDraft(null) }}>Start over</Button>
        </div>
      </Panel>
    </div>
  )
}
