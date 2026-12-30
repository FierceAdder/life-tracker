import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLatestData, useStore } from '../../data/StoreContext'
import { newId, type Item } from '../../data/types'
import { toDateStr } from '../../lib/dates'
import { detail, withCount } from '../../lib/goals'
import { Button, Field, Icon, Sheet, useToast } from '../../ui'
import { focusFirstInvalid } from '../college/parts'
import '../college/college.css'
import './goals.css'

const USUAL = ['Study', 'Career', 'Fitness', 'Health', 'Money', 'Skills', 'Personal']
const MEASURES = [['count', 'A number'], ['steps', 'Steps'], ['none', 'Just done']] as const
type Measure = (typeof MEASURES)[number][0]
type Errors = Partial<Record<'title' | 'date' | 'have' | 'target' | 'from' | 'steps', string>>

export default function GoalEditor({ item, onClose }: { item: Item; onClose: () => void }) {
  const store = useStore()
  const latest = useLatestData()
  const toast = useToast()
  const [isNew] = useState(() => !store.data.items.some(i => i.id === item.id))
  const [initial] = useState(() => {
    const { aspect, from, steps } = detail(item)
    return {
      title: item.title, aspect, date: item.date ?? '', note: item.note, steps,
      measure: (item.progress || isNew ? 'count' : steps.length ? 'steps' : 'none') as Measure,
      have: item.progress ? String(item.progress.have) : '', target: item.progress ? String(item.progress.target) : '',
      unit: item.progress?.unit ?? '', from: from ? String(from) : '',
    }
  })
  const [form, setForm] = useState(initial)
  const [step, setStep] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [failed, setFailed] = useState('')
  const busy = useRef(false)
  const used = store.data.items.filter(i => i.module === 'goals').map(i => detail(i).aspect).filter(Boolean)
  const aspects = [...new Set([...used, ...USUAL])]
  const set = (patch: Partial<typeof initial>) => setForm(f => ({ ...f, ...patch }))
  const field = (key: 'title' | 'aspect' | 'date' | 'have' | 'target' | 'unit' | 'from') => ({
    name: key, value: form[key], error: errors[key as keyof Errors], autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value }),
  })
  const number = { type: 'number', inputMode: 'decimal' as const, step: 'any' }
  // A step typed but not yet added still counts.
  const steps = step.trim() ? [...form.steps, { id: 'typed', text: step.trim(), done: false }] : form.steps

  const close = () => {
    if ((JSON.stringify(form) === JSON.stringify(initial) && !step.trim()) || window.confirm('Discard your changes?')) onClose()
  }
  const addStep = () => {
    if (!step.trim()) return
    set({ steps: [...form.steps, { id: newId(), text: step.trim(), done: false }] })
    setStep('')
  }

  function build(): Item {
    // On the goal as it is now: its count may have moved while this was open.
    const now = latest.current.items.find(i => i.id === item.id) ?? item
    const had = detail(now)
    const next: Item = {
      ...now, title: form.title.trim(), date: form.date || null, note: form.note.trim(),
      progress: null, goal: { ...had, aspect: form.aspect.trim(), from: 0, steps: form.measure === 'none' ? [] : steps.map(s => ({ ...s, id: s.id === 'typed' ? newId() : s.id })) },
    }
    if (form.measure !== 'count') return next
    const have = form.have === initial.have && now.progress ? now.progress.have : Number(form.have || form.from || 0)
    next.goal!.from = Number(form.from || 0)
    next.progress = { have, target: Number(form.target), unit: form.unit.trim() }
    if (isNew) return { ...next, goal: { ...next.goal!, history: [{ date: toDateStr(new Date()), have }] } }
    return now.progress && have !== now.progress.have
      ? withCount({ ...next, progress: { ...next.progress, have: now.progress.have } }, have, toDateStr(new Date())) : next
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy.current) return
    const el = e.currentTarget
    const found: Errors = {}
    if (!form.title.trim()) found.title = 'Add a title'
    if (form.measure === 'count') {
      if (!(Number(form.target) >= 0) || form.target === '') found.target = 'Add a target'
      else if (Number(form.target) === Number(form.from || 0)) found.target = 'Must differ from the start'
      if (Number(form.have || 0) < 0) found.have = 'This cannot be below 0'
      if (Number(form.from || 0) < 0) found.from = 'This cannot be below 0'
    }
    if (form.measure === 'steps' && !steps.length) found.steps = 'Add at least one step'
    // A half-typed date or number reads as empty, which would silently delete the saved one.
    for (const input of el.querySelectorAll('input')) {
      if (input.validity.badInput) found[input.name as keyof Errors] = input.type === 'date' ? 'Enter the whole date' : 'Enter a number'
    }
    flushSync(() => setErrors(found))
    if (Object.keys(found).length) return focusFirstInvalid(el)
    busy.current = true
    try {
      await store.save('items', build())
      onClose()
    } catch {
      busy.current = false
      setFailed('Could not save. Check your connection and try again.')
    }
  }

  async function remove() {
    if (busy.current) return
    busy.current = true
    const saved = latest.current.items.find(i => i.id === item.id) ?? item
    try {
      await store.remove('items', item.id)
    } catch {
      busy.current = false
      return setFailed('Could not delete. Check your connection and try again.')
    }
    onClose()
    toast(`Deleted ${saved.title}`, () => {
      store.save('items', saved).catch(() => toast('Could not bring it back. Check your connection.'))
    })
  }

  return (
    <Sheet open onClose={close} title={`${isNew ? 'Add' : 'Edit'} goal`}>
      <form className="college-form" onSubmit={submit} noValidate>
        <Field label="Title" {...field('title')} autoFocus={isNew} />
        <div className="goal-aspect">
          <Field label="Part of your life" maxLength={24} placeholder="Pick one or type your own" {...field('aspect')} />
          <div className="goal-names" role="group" aria-label="Parts of life">
            {aspects.map(a => <Button key={a} type="button" aria-pressed={form.aspect === a} onClick={() => set({ aspect: form.aspect === a ? '' : a })}>{a}</Button>)}
          </div>
        </div>
        <fieldset className="goal-measure">
          <legend>Measured by</legend>
          <div className="goal-names">
            {MEASURES.map(([id, name]) => <Button key={id} type="button" aria-pressed={form.measure === id} onClick={() => set({ measure: id })}>{name}</Button>)}
          </div>
        </fieldset>
        {form.measure === 'count' && (
          <fieldset className="college-progress">
            <legend>Progress</legend>
            <Field label="Have so far" {...number} {...field('have')} />
            <Field label="Target" {...number} {...field('target')} />
            <Field label="Unit" placeholder="pages" {...field('unit')} />
            <details className="goal-from" open={!!initial.from || undefined}>
              <summary>Counting down, or not from 0?</summary>
              <Field label="Started at" {...number} {...field('from')} />
              <p className="college-dim">For a 5 km time going from 32 to 25 minutes, this is 32.</p>
            </details>
          </fieldset>
        )}
        {form.measure !== 'none' && (
          <fieldset className="goal-steps-edit">
            <legend>{form.measure === 'steps' ? 'Steps' : 'Steps on the way (optional)'}</legend>
            <ul>
              {form.steps.map(s => (
                <li key={s.id}>
                  <input className="input" aria-label={`Step: ${s.text}`} value={s.text} maxLength={120}
                    onChange={e => set({ steps: form.steps.map(x => (x.id === s.id ? { ...x, text: e.target.value } : x)) })}
                    onBlur={() => { if (!s.text.trim()) set({ steps: form.steps.filter(x => x.id !== s.id) }) }} />
                  <button type="button" className="icon-btn" aria-label={`Remove step ${s.text}`} onClick={() => set({ steps: form.steps.filter(x => x.id !== s.id) })}><Icon name="close" /></button>
                </li>
              ))}
              <li>
                <input className="input" aria-label="New step" placeholder="Next step" value={step} maxLength={120}
                  aria-invalid={errors.steps ? true : undefined} aria-describedby={errors.steps ? 'goal-steps-error' : undefined}
                  onChange={e => setStep(e.target.value)}
                  // Enter adds the step instead of saving the whole goal.
                  onKeyDown={e => { if (e.key === 'Enter' && step.trim()) { e.preventDefault(); addStep() } }} />
                <button type="button" className="icon-btn" aria-label="Add step" onClick={addStep}><Icon name="add" /></button>
              </li>
            </ul>
            {errors.steps && <p className="field-error" id="goal-steps-error">{errors.steps}</p>}
          </fieldset>
        )}
        <Field label="Date" type="date" {...field('date')} />
        <div className="field">
          <label htmlFor="goal-note">Note</label>
          <textarea id="goal-note" className="input" value={form.note} onChange={e => set({ note: e.target.value })} />
        </div>
        {failed && <p className="field-error" role="alert">{failed}</p>}
        <div className="college-actions">
          {!isNew && <Button type="button" variant="danger" onClick={remove}>Delete</Button>}
          <Button type="submit" variant="solid">Save</Button>
        </div>
      </form>
    </Sheet>
  )
}
