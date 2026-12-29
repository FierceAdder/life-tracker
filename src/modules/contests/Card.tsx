import { Empty, Facts, upcoming, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { isUrgent } from '../../lib/attention'

export default function ContestsCard() {
  const { logs } = useStore().data
  const items = useVisibleItems().filter(i => i.module === 'contests')
  const now = useNow()
  const next = upcoming(items, logs, now).slice(0, 2)
  if (!next.length) return <Empty text="Your next two contests show here." add="Add a contest" to="/m/contests" />
  return <Facts list={next.map(({ item, date, time }) => ({ key: item.id, title: item.title, meta: when(item, date, time, now), urgent: isUrgent(item, now) }))} />
}
