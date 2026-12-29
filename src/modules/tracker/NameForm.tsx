import { useRef, useState, type FormEvent } from 'react'
import { useStore } from '../../data/StoreContext'
import { Button, Field } from '../../ui'
import './tracker.css'

type Props = { id: string; initial?: string; action: string; autoFocus?: boolean; onSave: (name: string) => Promise<void> }

/** The one name field for a tracker, used to create and to rename, so both follow the same rules. */
export default function NameForm({ id, initial = '', action, autoFocus, onSave }: Props) {
  const { areas } = useStore().data
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState('')
  const busy = useRef(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    const clean = name.trim()
    const taken = areas.some(a => a.module === 'tracker' && a.id !== id && a.name.toLowerCase() === clean.toLowerCase())
    const wrong = !clean ? 'Add a name' : clean.length > 40 ? 'Use 40 characters or fewer'
      : taken ? 'You already have a tracker with this name' : ''
    setError(wrong)
    setFailed('')
    if (wrong) return
    busy.current = true
    try {
      await onSave(clean)
    } catch {
      busy.current = false
      setFailed('Could not save. Check your connection and try again.')
    }
  }

  return (
    <form className="tracker-form" onSubmit={submit} noValidate>
      <Field label="Name" value={name} maxLength={40} error={error} autoFocus={autoFocus} autoComplete="off"
        onChange={e => setName(e.target.value)} />
      {failed && <p className="field-error" role="alert">{failed}</p>}
      <Button type="submit" variant="solid">{action}</Button>
    </form>
  )
}
