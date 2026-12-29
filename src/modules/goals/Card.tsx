import { byDate, Empty, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { isUrgent } from '../../lib/attention'

export default function GoalsCard() {
  const goals = useVisibleItems().filter(i => i.module === 'goals' && !i.done).sort(byDate).slice(0, 5)
  const now = useNow()
  if (!goals.length) return <Empty text="Progress on your goals shows here." add="Add a goal" to="/m/goals" />
  return (
    <ul className="dash-list">
      {goals.map(goal => (
        <li key={goal.id} className={isUrgent(goal, now) ? 'is-urgent' : undefined}>
          <span className="dash-fact">{goal.title}</span>
          {goal.progress && <span className="row-meta">{goal.progress.have} of {goal.progress.target} {goal.progress.unit}</span>}
          {goal.date && <span className="row-meta">{when(goal, goal.date, goal.time, now)}</span>}
          {goal.progress && goal.progress.target > 0 && (
            <progress aria-label={goal.title} max={goal.progress.target} value={goal.progress.have} />
          )}
        </li>
      ))}
    </ul>
  )
}
