import { byDate, Empty, Facts, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { isUrgent } from '../../lib/attention'

export default function TrackerCard({ areaId }: { areaId: string }) {
  const open = useVisibleItems().filter(i => i.areaId === areaId && !i.done).sort(byDate).slice(0, 3)
  const now = useNow()
  if (!open.length) return <Empty text="What you are tracking here shows up next." add="Add something" to={`/tracker/${areaId}`} />
  return <Facts list={open.map(item => ({
    key: item.id,
    title: item.title,
    meta: item.date ? when(item, item.date, item.time, now)
      : item.progress ? `${item.progress.have} of ${item.progress.target} ${item.progress.unit}` : undefined,
    urgent: isUrgent(item, now),
  }))} />
}
