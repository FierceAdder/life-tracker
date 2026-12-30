import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useStore } from '../../data/StoreContext'
import { newId, newItem, type Area, type DateStr, type ItemKind, type ModuleId } from '../../data/types'
import { formatDay, formatTime, toDateStr } from '../../lib/dates'
import { parseQuickAdd } from '../../lib/quickAdd'
import { dayInText } from '../../modules/college/parts'
import { MODULES } from '../../modules/registry'
import { Button, Sheet, useToast } from '../../ui'
import './quickadd.css'

/** Sent with `quickadd:open` to start on a chosen day, as the calendar does. */
export type Preset = { date: DateStr; time?: number }
type Edits = { title?: string; date?: DateStr | null; time?: number | null; module?: ModuleId; areaId?: string | null }

// Gym and habits need more than one line can say.
const NOT_OFFERED: ModuleId[] = ['gym', 'habits', 'plans']
const KINDS: Partial<Record<ModuleId, ItemKind>> = { college: 'assignment', contests: 'contest', goals: 'goal', quests: 'quest' }

export default function QuickAdd() {
  const store = useStore()
  const toast = useToast()
  const [text, setText] = useState('')
  const [edits, setEdits] = useState<Edits>({})
  const [preset, setPreset] = useState<Preset | null>(null)
  const [sheet, setSheet] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  // Kept across retries, so a save that half worked is replaced rather than copied.
  const id = useRef('')
  const busy = useRef(false)
  const box = useRef<HTMLInputElement>(null)

  const now = new Date()
  const today = toDateStr(now)
  const { profile, areas } = store.data
  // This semester's first: the reader takes the first of two subjects with the same name.
  const current = (a: Area) => Number(a.subject?.semester === profile.currentSemester)
  const subjects = areas.filter(a => a.module === 'college' && !a.hidden).sort((a, b) => current(b) - current(a))
  const parsed = parseQuickAdd(text, now, subjects)
  const offered = MODULES.filter(m => profile.modules.includes(m.id) && !NOT_OFFERED.includes(m.id))
  const module = [edits.module, parsed.module, 'events', 'quests', offered[0]?.id]
    .find(m => offered.some(o => o.id === m)) as ModuleId | undefined
  const title = edits.title ?? parsed.title
  const date = 'date' in edits ? edits.date! : preset?.date ?? parsed.date
  const time = 'time' in edits ? edits.time! : preset?.time ?? parsed.time
  const areaId = module !== 'college' ? null : 'areaId' in edits ? edits.areaId! : parsed.areaId
  const kind: ItemKind = module === 'events' ? (date ? 'event' : 'task')
    : module === parsed.module ? parsed.kind
    : KINDS[module!] ?? parsed.kind
  const preview = !hidden && (text.trim() !== '' || preset !== null)

  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent<Preset | null>).detail ?? null
      setPreset(detail)
      // The pressed day replaces a day or time picked earlier.
      if (detail) setEdits(({ date: _d, time: _t, ...rest }) => rest)
      setHidden(false)
      setSheet(true)
    }
    const slash = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      if ((e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      box.current?.focus()
    }
    window.addEventListener('quickadd:open', open)
    window.addEventListener('keydown', slash)
    return () => {
      window.removeEventListener('quickadd:open', open)
      window.removeEventListener('keydown', slash)
    }
  }, [])

  const clearMessages = () => { setError(''); setFailed(false) }

  function type(value: string) {
    setText(value)
    setHidden(false)
    clearMessages()
    if (!value) {
      setEdits({})
      id.current = ''
    } else id.current ||= newId()
  }

  function edit(patch: Edits) {
    setEdits(e => ({ ...e, ...patch }))
    clearMessages()
  }

  const close = () => {
    setSheet(false)
    setPreset(null)
    // With nothing typed there is no draft to keep hand-made parts for.
    if (!text.trim()) setEdits({})
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    if (!title.trim()) return setError('Add a few words')
    if (!module) return setError('Switch on a module in Settings first')
    // A half-typed day or time reads as empty, which would save without it.
    if ([...(e.currentTarget as HTMLElement).querySelectorAll('input')].some(i => i.validity.badInput)) return setError('Enter the whole day and time')
    busy.current = true
    setSaving(true)
    clearMessages()
    id.current ||= newId()
    const item = newItem({
      id: id.current, module, kind, title: title.trim(), areaId, date, time: date ? time : null,
      endTime: date && time === parsed.time ? parsed.endTime : null,
    })
    try {
      await store.save('items', item)
    } catch {
      setFailed(true)
      return
    } finally {
      busy.current = false
      setSaving(false)
    }
    setText('')
    setEdits({})
    id.current = ''
    // A toast cannot be pressed while a sheet is open, and Undo has to be.
    if (sheet) close()
    else box.current?.focus()
    const area = subjects.find(a => a.id === areaId)
    const where = area ? area.subject?.code || area.name : offered.find(m => m.id === module)!.name
    const when = date && `${dayInText(date, today)}${time === null ? '' : ` ${formatTime(time)}`}`
    toast(`Added to ${where}${when ? `, ${when}` : ''}`, () => {
      store.remove('items', item.id).catch(() => toast('Could not undo. Check your connection.'))
    })
  }

  function onKeyDown(e: KeyboardEvent) {
    // In the sheet, Escape belongs to the sheet.
    if (e.key === 'Escape' && !sheet) setHidden(true)
  }

  const form = (
    <form className={sheet ? 'quick-form' : 'quick-form quick-bar'} onSubmit={submit} onKeyDown={onKeyDown} noValidate>
      <div className="quick-line">
        <input ref={box} className="input quick-box" aria-label="Quick add" placeholder="DBMS assignment Friday 5pm"
          value={text} readOnly={saving} onChange={e => type(e.target.value)} autoFocus={sheet} autoComplete="off" enterKeyHint="done" />
        {error && <p className="field-error" role="alert">{error}</p>}
        <Button type="submit" variant="solid">Save</Button>
      </div>
      {preview && (
        <fieldset className="quick-read" disabled={saving}>
          <legend className="sr-only">How it was read</legend>
          <label className="quick-part quick-title">
            <span>Title</span>
            <input className="input" value={title} onChange={e => edit({ title: e.target.value })} autoComplete="off" />
          </label>
          <label className="quick-part">
            <span>Day {date && <b>{formatDay(date, today)}</b>}</span>
            <input className="input" type="date" value={date ?? ''}
              onChange={e => edit(e.target.value ? { date: e.target.value } : { date: null, time: null })} />
          </label>
          <label className="quick-part">
            <span>Time</span>
            <input className="input" type="time" value={time === null ? '' : formatTime(time)}
              onChange={e => {
                const [h, m] = e.target.value.split(':').map(Number)
                edit(e.target.value ? { time: h * 60 + m, ...(date ? {} : { date: today }) } : { time: null })
              }} />
          </label>
          <label className="quick-part">
            <span>Goes to</span>
            <select className="input" value={module ?? ''} onChange={e => edit({ module: e.target.value as ModuleId })}>
              {offered.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          {module === 'college' && subjects.length > 0 && (
            <label className="quick-part">
              <span>Subject</span>
              <select className="input" value={areaId ?? ''} onChange={e => edit({ areaId: e.target.value || null })}>
                <option value="">No subject</option>
                {subjects.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          )}
        </fieldset>
      )}
      {failed && <p className="field-error" role="alert">Couldn't save. Check your connection and try again.</p>}
    </form>
  )

  return sheet ? <Sheet open onClose={close} title="Add">{form}</Sheet> : <div className="quick-inline">{form}</div>
}
