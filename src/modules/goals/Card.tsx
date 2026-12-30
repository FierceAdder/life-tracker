import { byDate, Empty, when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { isUrgent } from '../../lib/attention'
import { byAspect, detail, fraction } from '../../lib/goals'
import Ring from './Ring'

export default function GoalsCard() {
  const goals = useVisibleItems().filter(i => i.module === 'goals' && !i.done).sort(byDate)
  const now = useNow()
  if (!goals.length) return <Empty text="Progress on your goals shows here." add="Add a goal" to="/m/goals" />
  // The soonest of every part of life before the second of any, so no part drops out of sight.
  const parts = byAspect(goals)
  const shown = goals.map((_, n) => parts.flatMap(p => p.goals[n] ?? [])).flat().slice(0, 5)
  return (
    <ul className="dash-list">
      {shown.map(goal => {
        const { aspect, steps } = detail(goal)
        const next = steps.find(s => !s.done)
        return (
          <li key={goal.id} className={isUrgent(goal, now) ? 'goal-line is-urgent' : 'goal-line'}>
            <Ring share={fraction(goal)} />
            <div>
              {aspect && <span className="dash-label">{aspect}</span>}
              <span className="dash-fact">{goal.title}</span>
              {goal.progress ? <span className="row-meta">{goal.progress.have} of {goal.progress.target} {goal.progress.unit}</span>
                : next && <span className="row-meta">Next: {next.text}</span>}
              {goal.date && <span className="row-meta">{when(goal, goal.date, goal.time, now)}</span>}
            </div>
          </li>
        )
      })}
      {goals.length > shown.length && <li><span className="row-meta">{goals.length - shown.length} more</span></li>}
    </ul>
  )
}
