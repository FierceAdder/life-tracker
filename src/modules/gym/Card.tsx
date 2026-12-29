import { Empty, Facts } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useStore } from '../../data/StoreContext'
import { addDays, formatDay, toDateStr, weekday } from '../../lib/dates'

export default function GymCard() {
  const { workouts } = useStore().data
  const today = toDateStr(useNow())
  const finished = workouts.filter(w => w.endedAt !== null)
  const last = [...finished].sort((a, b) => b.startedAt - a.startedAt)[0]
  if (!last) return <Empty text="Your last workout and this week's count show here." add="Start a workout" to="/m/gym" />
  const monday = addDays(today, -((weekday(today) + 6) % 7))
  const count = finished.filter(w => w.date >= monday && w.date <= today).length
  return (
    <Facts list={[
      { key: 'last', label: 'Last workout', title: last.name, meta: formatDay(last.date, today) },
      { key: 'week', title: `${count} workout${count === 1 ? '' : 's'} this week` },
    ]} />
  )
}
