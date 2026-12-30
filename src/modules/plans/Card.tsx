import { dayInText, Empty } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useStore } from '../../data/StoreContext'
import { toDateStr } from '../../lib/dates'
import { dayTasks, isDone, planProgress } from '../../lib/plans'
import Ring from '../goals/Ring'
import { nextUp, where } from './parts'
import './plans.css'

export default function PlansCard() {
  const plans = useStore().data.plans.filter(p => !p.ended)
  const today = toDateStr(useNow())
  if (!plans.length) return <Empty text="Plans you import show their daily tasks here." add="Import a plan" to="/m/plans?import=1" />
  return (
    <ul className="dash-list">
      {plans.map(plan => {
        const { done, total } = planProgress(plan, today)
        const day = dayTasks(plan, today)
        const next = [...day.today, ...day.windows].some(t => !isDone(t, today)) ? null : nextUp([plan], today)
        return (
          <li key={plan.id} className="plan-line">
            <Ring share={total ? done / total : null} />
            <div>
              <span className="dash-fact">{plan.title}</span>
              <span className="row-meta">{where(plan, today)}</span>
              {next && <span className="row-meta">Next, {dayInText(next.date, today)}: {next.task.text}</span>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
