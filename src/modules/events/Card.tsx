import { Empty, Facts, Lead, upcoming, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { isUrgent } from '../../lib/attention'

export default function EventsCard() {
  const { logs } = useStore().data
  const items = useVisibleItems().filter(i => i.module === 'events')
  const now = useNow()
  const next = upcoming(items, logs, now).slice(0, 5)
  if (!next.length) return <Empty text="Your next events show here." add="Add an event" to="/m/events" />
  const [first, ...rest] = next
  return (
    <>
      <Lead {...first} now={now} />
      {rest.length > 0 && <Facts list={rest.map(({ item, date, time }) => ({ key: item.id, title: item.title, meta: when(item, date, time, now), urgent: isUrgent(item, now) }))} />}
    </>
  )
}
