import { Link } from 'react-router'
import { useStore } from '../../data/StoreContext'
import type { DateStr, Workout } from '../../data/types'
import { daysBetween, formatDay, toDateStr } from '../../lib/dates'
import { bestSet, progress } from '../../lib/gym'
import { Panel, Row } from '../../ui'
import { formatSet, useExercises } from './ExercisePicker'
import './gym.css'

type Point = { date: DateStr; weight: number; reps: number }
const W = 320, H = 184, X = 28, TOP = 26, BOTTOM = 140

// One series, so no legend. The first, latest and highest values are written on the line; the list below has all.
function ProgressLine({ points, unit, today }: { points: Point[]; unit: string; today: DateStr }) {
  const byReps = points.every(p => p.weight === 0)
  const value = (p: Point) => (byReps ? p.reps : p.weight)
  const values = points.map(value)
  const min = Math.min(...values), max = Math.max(...values)
  const [first, last, top] = [points[0], points.at(-1)!, points[values.indexOf(max)]]
  const span = daysBetween(first.date, last.date)
  const x = (p: Point) => X + (daysBetween(first.date, p.date) / span) * (W - 2 * X)
  const y = (p: Point) => (max === min ? (TOP + BOTTOM) / 2 : BOTTOM - ((value(p) - min) / (max - min)) * (BOTTOM - TOP))
  const short = (p: Point) => (byReps ? `${p.reps} reps` : `${p.weight} ${unit}`)
  const summary = `Best set on each day, ${points.length} days. From ${formatSet(first, unit)} on ${formatDay(first.date, today)} `
    + `to ${formatSet(last, unit)} on ${formatDay(last.date, today)}. Highest ${formatSet(top, unit)}.`
  return (
    <figure className="gym-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        <line className="gym-axis" x1="0" x2={W} y1={BOTTOM + 24} y2={BOTTOM + 24} />
        <polyline className="gym-line" points={points.map(p => `${x(p)},${y(p)}`).join(' ')} />
        {points.map(p => (
          <circle key={p.date} className="gym-dot" cx={x(p)} cy={y(p)} r="4">
            <title>{`${formatDay(p.date, today)}: ${formatSet(p, unit)}`}</title>
          </circle>
        ))}
        {[...new Set([first, top, last])].map(p => (
          // An end label goes under its point when the line leaves upwards, so the two do not cross.
          <text key={p.date} x={x(p)}
            y={(p === first && value(points[1]) > value(p)) || (p === last && value(points.at(-2)!) > value(p)) ? y(p) + 18 : y(p) - 10} textAnchor={p === first ? 'start' : p === last ? 'end' : 'middle'}
            dx={p === first ? -6 : p === last ? 6 : 0}>{short(p)}</text>
        ))}
        <text className="gym-tick-label" x="0" y={H - 4}>{formatDay(first.date, today)}</text>
        <text className="gym-tick-label" x={W} y={H - 4} textAnchor="end">{formatDay(last.date, today)}</text>
      </svg>
      <figcaption className="gym-dim">{summary}</figcaption>
    </figure>
  )
}

export default function ExerciseHistory({ id, workouts }: { id: string; workouts: Workout[] }) {
  const unit = useStore().data.profile.weightUnit
  const { name } = useExercises()
  const today = toDateStr(new Date())
  const points = progress(workouts, id)
  const best = bestSet(workouts, id)
  const sessions = workouts
    .filter(w => w.endedAt !== null && w.sets.some(s => s.exerciseId === id && s.done))
    .sort((a, b) => b.startedAt - a.startedAt)

  return (
    <div className="gym-page">
      <Link className="gym-back" to="/m/gym">Back to gym</Link>
      <h1>{name(id)}</h1>
      {!sessions.length ? <p className="gym-dim">No finished sets yet.</p> : (
        <>
          <Panel title="Progress">
            {best && <p>Best set: <strong>{formatSet(best, unit)}</strong></p>}
            {points.length > 1 ? <ProgressLine points={points} unit={unit} today={today} />
              : <p className="gym-dim">A line appears after a second day.</p>}
          </Panel>
          <Panel title="Every session">
            <ul className="gym-list">
              {sessions.map(w => (
                <li key={w.id}>
                  <Row title={formatDay(w.date, today)}
                    meta={w.sets.filter(s => s.exerciseId === id && s.done).map(s => formatSet(s, unit)).join(', ')} />
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  )
}
