import { Empty } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { toDateStr } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { Row, useToast } from '../../ui'

export default function HabitsCard() {
  const store = useStore()
  const items = useVisibleItems().filter(i => i.module === 'habits')
  const toast = useToast()
  const today = toDateStr(useNow())
  const todays = occurrences(items, store.data.logs, today, today).filter(o => o.status !== 'cancelled')

  if (!items.length) return <Empty text="Today's habits show here, ready to tick." add="Add a habit" to="/m/habits" />
  if (!todays.length) return <p className="dash-note">No habits for today</p>

  const toggle = (itemId: string, done: boolean) => {
    const id = `${itemId}:${today}`
    const change = done ? store.remove('logs', id) : store.save('logs', { id, itemId, date: today, status: 'done' })
    change.catch(() => toast('Could not save. Try again.'))
  }
  return (
    <ul className="dash-list">
      {todays.map(({ item, status }) => (
        <li key={item.id}>
          <Row title={item.title} done={status === 'done'} onToggle={() => toggle(item.id, status === 'done')} />
        </li>
      ))}
    </ul>
  )
}
