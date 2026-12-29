import { Lead, upcoming } from '../../app/Dashboard/cardParts'
import { useStore } from '../../data/StoreContext'
import type { Item } from '../../data/types'
import { addDays, toDateStr } from '../../lib/dates'
import { Panel, Stats } from '../../ui'
import MiniMonth from './MiniMonth'
import '../../app/Dashboard/dash.css'
import './shared.css'

/** Beside a list of dated things: the next one, a month to look at, and how many are ahead. */
export default function AheadSide({ items, now }: { items: Item[]; now: Date }) {
  const ahead = upcoming(items, useStore().data.logs, now)
  const today = toDateStr(now)
  const within = (days: number) => ahead.filter(a => a.date <= addDays(today, days)).length
  return (
    <>
      {ahead[0] && <Panel title="Next up"><Lead {...ahead[0]} now={now} /><Stats list={[['Next 7 days', within(6)], ['Next 30 days', within(29)], ['In all', ahead.length]]} /></Panel>}
      <MiniMonth items={items} now={now} />
    </>
  )
}
