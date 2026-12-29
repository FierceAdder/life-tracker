// What the Events, Contests, Goals and Side quests pages share.
import { useRef, useState, type ReactNode } from 'react'
import { useStore } from '../../data/StoreContext'
import type { DateStr, Item } from '../../data/types'
import { isUrgent } from '../../lib/attention'
import { addDays, daysBetween, formatDay, formatTime, minutesOf, toDateStr } from '../../lib/dates'
import { endMinute, occurrences } from '../../lib/occurrences'
import { Button, linger, Row, useLingering, useToast } from '../../ui'
import ItemEditor, { cleanUrl } from '../college/ItemEditor'
import { bySoonest, dayInText, daysLeft, isPast } from '../college/parts'
import './shared.css'

/** Heading, Add button and the editor. `blank` makes the new item, `side` is the second column. */
export function ModulePage({ title, add, blank, side, children }: {
  title: string; add: string; blank: () => Item; side?: ReactNode; children: (open: (item: Item) => void) => ReactNode
}) {
  const [editing, setEditing] = useState<Item | null>(null)
  return (
    <div className="life-page">
      <header className="life-head">
        <h1>{title}</h1>
        <Button type="button" variant="solid" onClick={() => setEditing(blank())}>{add}</Button>
      </header>
      <div className="cols">
        <div className="life-box" tabIndex={-1}>{children(setEditing)}</div>
        {side && <div className="cols-side">{side}</div>}
      </div>
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

export function Fold({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  return count ? (
    <details className="life-fold">
      <summary>{label} ({count})</summary>
      {children}
    </details>
  ) : null
}

// The pressed control leaves with its row; the keyboard stays on the list, not on the page body.
export const holdFocus = () => document.activeElement?.closest<HTMLElement>('.life-box')?.focus()

/** Puts `done` back on the item as it is now, so later changes stay and a deleted item stays deleted. */
export function useUndoDone() {
  const store = useStore()
  const latest = useRef(store.data.items)
  latest.current = store.data.items
  return (was: Item): Promise<void> => {
    const now = latest.current.find(i => i.id === was.id)
    return now ? store.save('items', { ...now, done: was.done }) : Promise.resolve()
  }
}

export function useToggleDone() {
  const store = useStore()
  const toast = useToast()
  const undo = useUndoDone()
  return (item: Item) => {
    holdFocus()
    if (!item.done) linger(item.id)
    store.save('items', { ...item, done: !item.done }).then(
      () => toast(item.done ? 'Marked not done' : 'Marked done', () => {
        undo(item).catch(() => toast('Could not undo. Check your connection.'))
      }),
      () => toast('Could not save. Check your connection.'),
    )
  }
}

export function ItemLink({ item }: { item: Item }) {
  const url = cleanUrl(item.url)
  return url ? (
    <a className="life-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open link for ${item.title}`}>Open link</a>
  ) : null
}

/** An item placed in time. For a weekly repeat, `date` is the one date worth showing. */
export interface Entry {
  item: Item; date: DateStr | null; endDate: DateStr | null
  past: boolean; done: boolean; running: boolean; overdue: boolean; urgent: boolean
}

function useEntries(items: Item[], now: Date): Entry[] {
  const { data } = useStore()
  const today = toDateStr(now)
  const minute = minutesOf(now)

  return items.map(item => {
    let { date, endDate, done } = item
    let over = false
    if (item.repeat && date) {
      // From yesterday, for one running past midnight. Far enough on to step over cancelled weeks.
      const to = addDays(date > today ? date : today, 60)
      const next = occurrences([item], data.logs, addDays(today, -1), to).find(o =>
        o.status !== 'cancelled' && o.status !== 'done' && !isPast({ ...item, repeat: null, endDate: null, date: o.date }, now))
      over = !next
      date = next?.date ?? item.repeat.until ?? date
      endDate = null
    }
    const shown = { ...item, date, endDate, repeat: null }
    const task = item.kind === 'task'
    const due = endDate ?? date
    const dueTime = endDate && endDate !== date ? item.endTime : item.time
    // An unfinished task never slides into Past: it stays in sight as overdue.
    const overdue = task && !done && !over && !!due && (due < today || (due === today && dueTime !== null && dueTime < minute))
    const past = done || over || (!task && !!date && isPast(shown, now))
    const running = !task && !past && !!date && (date < today || (date === today && item.time !== null && item.time <= minute))
    return { item, date, endDate, done, past, running, overdue, urgent: !past && isUrgent(shown, now) }
  })
}

export function countdown({ date, endDate, running, overdue }: Entry, today: DateStr): string {
  if (!date) return ''
  if (overdue) return `Overdue, was due ${dayInText(date, today)}`
  if (!running) return daysLeft(date, today)
  return endDate && endDate > date ? `On now, ends ${dayInText(endDate, today)}` : 'On now'
}

export function length({ item, date, endDate }: Entry): string {
  if (item.time !== null && item.endTime !== null && date) {
    const min = endMinute({ ...item, date, endDate, repeat: null }, date) - item.time
    const hours = Math.floor(min / 60)
    if (hours >= 48) return `${Math.round(min / 1440)} days long`
    return [hours && `${hours} h`, min % 60 && `${min % 60} min`, 'long'].filter(Boolean).join(' ')
  }
  return date && endDate && endDate > date ? `${daysBetween(date, endDate) + 1} days long` : ''
}

export const clock = (e: Entry) => (e.item.time === null ? '' : formatTime(e.item.time))
export const day = (e: Entry, today: DateStr) => (e.date ? formatDay(e.date, today) : '')

/** Today, This week, Later and No date, soonest first, then Past folded away, most recent first. */
export function Agenda({ items, now, onOpen, lead, details }: {
  items: Item[]; now: Date; onOpen: (item: Item) => void
  lead: (entry: Entry) => ReactNode; details: (entry: Entry) => ReactNode[]
}) {
  const store = useStore()
  const toast = useToast()
  const toggleDone = useToggleDone()
  const today = toDateStr(now)
  const lingering = useLingering()
  // Placed as if still open for a moment after a tick, then shown where it belongs.
  const entries = useEntries(items.map(i => (lingering.has(i.id) ? { ...i, done: false } : i)), now).sort((a, b) =>
    Number(b.overdue) - Number(a.overdue) || bySoonest({ ...a.item, date: a.date }, { ...b.item, date: b.date }))

  const nameOf = (e: Entry) =>
    e.past ? 'Past' : !e.date ? 'No date' : daysBetween(today, e.date) <= 0 ? 'Today' : daysBetween(today, e.date) <= 6 ? 'This week' : 'Later'
  const group = (name: string) => entries.filter(e => nameOf(e) === name)
  const past = group('Past').sort((a, b) =>
    (b.endDate ?? b.date ?? '').localeCompare(a.endDate ?? a.date ?? '') || (b.item.time ?? 1440) - (a.item.time ?? 1440))

  const toggle = (e: Entry) => {
    if (!e.item.repeat || !e.date) return toggleDone(e.item)
    // A repeating task is ticked for one date only.
    const id = `${e.item.id}:${e.date}`
    holdFocus()
    store.save('logs', { id, itemId: e.item.id, date: e.date, status: 'done' }).then(
      () => toast('Marked done', () => {
        store.remove('logs', id).catch(() => toast('Could not undo. Check your connection.'))
      }),
      () => toast('Could not save. Check your connection.'),
    )
  }

  const list = (rows: Entry[], open = true) => (
    <ul className={open ? 'life-list open-list' : 'life-list'}>
      {rows.map(e => (
        <li key={e.item.id} className={e.urgent ? 'life-entry is-urgent' : 'life-entry'}>
          {lead(e)}
          <Row
            title={e.item.title}
            meta={<span className="life-meta">{details(e).filter(Boolean).map((part, i) => <span key={i}>{part}</span>)}</span>}
            urgent={e.urgent}
            done={e.done || items.some(i => i.id === e.item.id && i.done)}
            onToggle={e.item.kind === 'task' && e.item.source === 'user' ? () => toggle(e) : undefined}
            onOpen={() => onOpen(e.item)}
          />
          <ItemLink item={e.item} />
        </li>
      ))}
    </ul>
  )

  return (
    <>
      {['Today', 'This week', 'Later', 'No date'].map(name => {
        const rows = group(name)
        return rows.length ? (
          <section key={name} className="life-group" aria-label={name}>
            <h2>{name}</h2>
            {list(rows)}
          </section>
        ) : null
      })}
      {past.length === entries.length && <p className="life-dim">Nothing coming up.</p>}
      <Fold label="Past" count={past.length}>{list(past, false)}</Fold>
    </>
  )
}
