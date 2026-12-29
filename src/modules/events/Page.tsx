import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { newItem } from '../../data/types'
import { toDateStr } from '../../lib/dates'
import { Panel } from '../../ui'
import AheadSide from '../shared/AheadSide'
import { Agenda, clock, countdown, day, ModulePage, type Entry } from '../shared/ItemList'

const part = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00`).toLocaleDateString('en-US', options)

// A leaf from a wall calendar. Screen readers get the day from the row instead.
function Leaf({ date }: Entry) {
  return (
    <span className="life-leaf" aria-hidden="true">
      {date && <>
        <span>{part(date, { weekday: 'short' })}</span>
        <strong>{part(date, { day: 'numeric' })}</strong>
        <span>{part(date, { month: 'short' })}</span>
      </>}
    </span>
  )
}

export default function EventsPage() {
  const items = useVisibleItems().filter(i => i.module === 'events')
  const now = useNow()
  const today = toDateStr(now)

  const details = (e: Entry) => {
    // The leaf shows the day, so the words are only for screen readers.
    const when = e.date && <span className="sr-only">{day(e, today)}</span>
    const until = !e.running && e.date && e.endDate && e.endDate > e.date ? `to ${day({ ...e, date: e.endDate }, today)}` : ''
    return [when, e.past ? '' : countdown(e, today), clock(e), until, e.item.place]
  }

  return (
    <ModulePage title="Events" add="Add event" blank={() => newItem({ module: 'events', kind: 'event', title: '' })}
      side={<AheadSide items={items} now={now} />}>
      {open => (
        <Panel>
          {items.length
            ? <Agenda items={items} now={now} onOpen={open} lead={Leaf} details={details} />
            : <p className="life-empty">Plans, functions, trips and the odd errand go here.</p>}
        </Panel>
      )}
    </ModulePage>
  )
}
