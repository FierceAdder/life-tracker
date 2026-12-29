import { useState } from 'react'
import { Link } from 'react-router'
import type { DateStr, Workout } from '../../data/types'
import { addDays, formatDay } from '../../lib/dates'
import { REGIONS, regionSets, regionsOf, type RegionId } from '../../lib/gym'
import { Button } from '../../ui'
import BodyMap from './BodyMap'
import { useExercises } from './ExercisePicker'
import './body.css'

// `full` is how many sets light a muscle completely: a scale for the picture, not a target to reach.
const RANGES = [
  { name: 'Today', days: 1, full: 6, words: 'today' },
  { name: '7 days', days: 7, full: 12, words: 'in the last 7 days' },
  { name: '30 days', days: 30, full: 45, words: 'in the last 30 days' },
]
const sets = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`
const join = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0])

export function useMuscles(workouts: Workout[], today: DateStr, range: number) {
  const { all, name, loading } = useExercises()
  const { days, full, words } = RANGES[range]
  const from = addDays(today, 1 - days)
  const counts = regionSets(workouts, all, from, today)
  const levels = Object.fromEntries(REGIONS.map(r => [r.id, counts[r.id] && Math.min(1, .18 + (.82 * counts[r.id]) / full)])) as Record<RegionId, number>
  const worked = REGIONS.filter(r => counts[r.id]).sort((a, b) => counts[b.id] - counts[a.id])
  const label = worked.length ? `Muscles worked ${words}: ${join(worked.map(r => `${r.name.toLowerCase()} ${sets(counts[r.id])}`))}.` : `No sets ${words}.`
  return { all, name, loading, from, counts, levels, worked, label, words }
}

export default function Muscles({ workouts, today }: { workouts: Workout[]; today: DateStr }) {
  const [range, setRange] = useState(1)
  const [picked, setPicked] = useState<RegionId | null>(null)
  const { all, name, from, counts, levels, worked, label, words } = useMuscles(workouts, today, range)
  const most = Math.max(1, ...Object.values(counts))
  const region = REGIONS.find(r => r.id === picked)

  // What trained the picked muscle, and when it was last trained at all.
  const known = new Map(all.map(e => [e.id, regionsOf(e)]))
  const own = workouts.map(w => ({ w, sets: w.sets.filter(s => s.done && picked && known.get(s.exerciseId)?.includes(picked)) })).filter(x => x.sets.length)
  const last = own.map(x => x.w.date).sort().at(-1)
  const exercises = new Map<string, number>()
  for (const x of own) if (x.w.date >= from && x.w.date <= today) for (const s of x.sets) exercises.set(s.exerciseId, (exercises.get(s.exerciseId) ?? 0) + 1)

  return (
    <div className="body-panel">
      <BodyMap levels={levels} label={label} onPick={setPicked} />
      <div className="body-side">
        <div className="body-ranges" role="group" aria-label="Period">
          {RANGES.map((r, i) => <Button key={r.name} aria-pressed={i === range} onClick={() => setRange(i)}>{r.name}</Button>)}
        </div>
        <p className="gym-dim" aria-live="polite">
          {worked.length ? `Most ${words}: ${join(worked.slice(0, 3).map(r => r.name.toLowerCase()))}.` : `No sets ${words}.`} Brighter means more sets.
        </p>
        <ul className="body-list">
          {REGIONS.map(r => (
            <li key={r.id}>
              <button type="button" aria-expanded={picked === r.id} aria-label={`${r.name}, ${sets(counts[r.id])}`} onClick={() => setPicked(picked === r.id ? null : r.id)}>
                <span>{r.name}</span>
                <span>{counts[r.id] || <span className="gym-dim">0</span>}</span>
                <i aria-hidden="true"><b style={{ transform: `scaleX(${counts[r.id] / most})` }} /></i>
              </button>
            </li>
          ))}
        </ul>
        {region && (
          <div className="body-detail" key={region.id}>
            <h3>{region.name}</h3>
            <p className="gym-dim">{sets(counts[region.id])} {words}. {last ? `Last trained ${formatDay(last, today).replace(/^T|^Y/, c => c.toLowerCase())}.` : 'Not trained yet.'}</p>
            {[...exercises].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
              <Link key={id} to={`/m/gym?exercise=${encodeURIComponent(id)}`}>{name(id)}<span className="gym-dim">{sets(n)}</span></Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
