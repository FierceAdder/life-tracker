import { useState } from 'react'
import { useStore } from '../../data/StoreContext'
import { formatDay, toDateStr } from '../../lib/dates'
import { Button } from '../../ui'
import type { Held, useWorkouts } from './drafts'
import { formatSet } from './ExercisePicker'

type Props = { held: Held; workouts: ReturnType<typeof useWorkouts>; name: (exerciseId: string) => string }

/** Ticked sets waiting for a decision, because their workout was changed or deleted on another device. */
export default function HeldSets({ held: { why, w, sets }, workouts, name }: Props) {
  const unit = useStore().data.profile.weightUnit
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const count = `${sets.length} ticked ${sets.length === 1 ? 'set' : 'sets'}`

  async function add() {
    setBusy(true)
    setFailed(false)
    try {
      await workouts.addHeld(w.id)
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }

  return (
    <div className="gym-held" role="alert">
      <p><strong>{w.name}, {formatDay(w.date, toDateStr(new Date()))}</strong></p>
      <p>
        {why === 'deleted' ? `It was deleted on another device. This device still has ${count}.`
          : `It was changed on another device. ${count} from this device ${sets.length === 1 ? 'is' : 'are'} not in it.`}
      </p>
      <ul className="gym-list gym-dim">
        {sets.map((s, i) => <li key={i}>{name(s.exerciseId)} {formatSet(s, unit)}</li>)}
      </ul>
      {failed && <p className="gym-error">Could not save. Check your connection and try again.</p>}
      <div className="gym-actions">
        <Button onClick={() => { if (window.confirm('Discard these sets? This cannot be undone.')) workouts.discardHeld(w.id) }} disabled={busy}>Discard</Button>
        <Button variant="solid" onClick={add} disabled={busy}>{why === 'deleted' ? 'Save it again' : 'Add these sets'}</Button>
      </div>
    </div>
  )
}
