import { Empty } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { daysBetween, toDateStr } from '../../lib/dates'

// One idea a day, and no dates shown: a side quest is never late.
export default function QuestsCard() {
  const quests = useVisibleItems().filter(i => i.module === 'quests' && !i.done).sort((a, b) => a.id.localeCompare(b.id))
  const now = useNow()
  if (!quests.length) return <Empty text="One idea for a free moment shows here." add="Add a side quest" to="/m/quests" />
  const quest = quests[Math.abs(daysBetween('2000-01-01', toDateStr(now))) % quests.length]
  return (
    <div className="dash-quest">
      <p>{quest.title}</p>
      {quest.note && <p className="row-meta">{quest.note}</p>}
      {quests.length > 1 && <p className="row-meta">{quests.length - 1} more {quests.length === 2 ? 'idea' : 'ideas'} on the list</p>}
    </div>
  )
}
