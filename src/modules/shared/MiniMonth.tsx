import { useState } from 'react'
import { Link } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { Item } from '../../data/types'
import { addDays, toDateStr, weekday } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { Button, Panel } from '../../ui'

/** One month with a mark on every day that has something. A day opens in the calendar. */
export default function MiniMonth({ items, now }: { items: Item[]; now: Date }) {
  const { logs } = useStore().data
  const [ahead, setAhead] = useState(0)
  const today = toDateStr(now)
  const first = new Date(now.getFullYear(), now.getMonth() + ahead, 1, 12)
  const month = toDateStr(first).slice(0, 7)
  const start = addDays(`${month}-01`, -((weekday(`${month}-01`) + 6) % 7))
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((_, i, all) => i < 28 || all[i - (i % 7)].startsWith(month))
  const found = occurrences(items.filter(i => i.date), logs, days[0], days.at(-1)!).filter(o => o.status !== 'cancelled')

  return (
    <Panel title={first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} action={
      <div className="mini-moves">
        {ahead !== 0 && <Button onClick={() => setAhead(0)}>Now</Button>}
        <Button aria-label="Month before" onClick={() => setAhead(a => a - 1)}>‹</Button>
        <Button aria-label="Month after" onClick={() => setAhead(a => a + 1)}>›</Button>
      </div>
    }>
      <ol className="mini-month">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <li key={i} aria-hidden="true">{d}</li>)}
        {days.map(date => {
          const own = [...new Set(found.filter(o => o.date === date).map(o => o.item.title))]
          const at = new Date(`${date}T12:00`)
          return (
            <li key={date} className={[date === today && 'is-today', !date.startsWith(month) && 'is-other', own.length && 'has-some'].filter(Boolean).join(' ')}>
              <Link to={`/calendar?day=${date}`} title={own.join(', ') || undefined}
                aria-label={`${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${own.length ? `: ${own.join(', ')}` : ''}`}>
                {at.getDate()}
              </Link>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
