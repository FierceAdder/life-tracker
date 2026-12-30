import { useId } from 'react'
import type { ModuleId } from '../data/types'
import { MODULES } from '../modules/registry'
import { Icon } from '../ui'
import './switches.css'

const ABOUT: Record<ModuleId, string> = {
  college: 'Classes, assignments, exams, grades and attendance.',
  contests: 'Coding contests and hackathons with their dates.',
  events: 'Things happening on a particular day.',
  goals: 'Targets you are working towards, with progress.',
  quests: 'Things to try when you are free. Never overdue.',
  habits: 'Small things to tick off on the days you choose.',
  plans: 'Plans you import, with what to do each day.',
  gym: 'Routines and workouts, with the weight you lifted.',
}

/** One switch per module. `onChange` gets the new list, in registry order. */
export default function ModuleSwitches({ on, onChange }: { on: ModuleId[]; onChange: (next: ModuleId[]) => void }) {
  const base = useId()
  return (
    <ul className="switches">
      {MODULES.map(m => (
        <li key={m.id}>
          <label>
            <Icon name={m.id} />
            <span className="switches-text">
              <span>{m.name}</span>
              <span className="switches-about" id={base + m.id}>{ABOUT[m.id]}</span>
            </span>
            <input type="checkbox" role="switch" aria-label={m.name} aria-describedby={base + m.id} checked={on.includes(m.id)}
              onChange={e => onChange(MODULES.map(x => x.id).filter(id => (id === m.id ? e.target.checked : on.includes(id))))} />
          </label>
        </li>
      ))}
    </ul>
  )
}
