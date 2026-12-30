import { Link } from 'react-router'
import { dayInText } from '../../app/Dashboard/cardParts'
import { useStore } from '../../data/StoreContext'
import { daysBetween, toDateStr } from '../../lib/dates'
import { dayTasks, isDone } from '../../lib/plans'
import { OpenArrow, Panel, Row } from '../../ui'
import { nextUp, usePlanActions } from './parts'
import './plans.css'

export default function TodayPlan({ now }: { now: Date }) {
  const { data } = useStore()
  const { tick } = usePlanActions()
  if (!data.profile.modules.includes('plans')) return null

  const today = toDateStr(now)
  const running = data.plans.filter(p => !p.ended)
  const views = running.map(plan => ({ plan, ...dayTasks(plan, today) }))
  const todays = views.flatMap(v => v.today.map(task => ({ plan: v.plan, task, window: false })))
  const windows = views.flatMap(v => v.windows.map(task => ({ plan: v.plan, task, window: true })))
    .sort((a, b) => a.task.to!.localeCompare(b.task.to!))
  const late = views.flatMap(v => v.late.filter(t => !t.done.length).map(() => v.plan))
  if (!todays.length && !windows.length && !late.length) return null

  const rows = [...todays, ...windows.slice(0, 3)].slice(0, 6)
  const more = todays.length + windows.length - rows.length
  const allDone = todays.length > 0 && todays.every(r => isDone(r.task, today))
  const next = allDone ? nextUp(running, today) : null

  return (
    <Panel title="Today's plan" opens action={<OpenArrow to="/m/plans" name="Plans" />}>
      {allDone && <p className="plan-say">Done for today.{next && ` Next, ${dayInText(next.date, today)}: ${next.task.text}`}</p>}
      <ul className="plan-rows">
        {rows.map(({ plan, task, window }) => {
          const done = isDone(task, today)
          const meta = [running.length > 1 && plan.title, window && `Any time until ${dayInText(task.to!, today)}`].filter(Boolean).join(' · ')
          return (
            <li key={`${plan.id}:${task.id}`}>
              <Row title={task.text} meta={meta || undefined} done={done} urgent={window && !done && daysBetween(today, task.to!) <= 1}
                onToggle={() => tick(plan, task, today)} />
            </li>
          )
        })}
      </ul>
      {more > 0 && <Link className="plan-link" to="/m/plans">{more} more</Link>}
      {late.length > 0 && <Link className="plan-link" to={`/m/plans?plan=${late[0].id}`}>{late.length} left over from earlier</Link>}
    </Panel>
  )
}
