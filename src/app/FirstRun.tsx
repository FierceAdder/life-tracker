import { useState, type FormEvent } from 'react'
import { DEFAULT_PROFILE, type ModuleId, type Profile } from '../data/types'
import { Button, Field, Panel } from '../ui'
import ModuleSwitches from './ModuleSwitches'
import { useAccount } from './Settings'
import './firstrun.css'

type Props = { suggestedName: string; onFinish: (patch: Pick<Profile, 'name' | 'modules'>) => Promise<void> }

export default function FirstRun({ suggestedName, onFinish }: Props) {
  const account = useAccount()
  const [step, setStep] = useState<'name' | 'modules'>('name')
  const [name, setName] = useState(suggestedName.slice(0, 60))
  const [modules, setModules] = useState<ModuleId[]>(DEFAULT_PROFILE.modules)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Add a name')
    setError('')
    if (step === 'name') return setStep('modules')
    setBusy(true)
    try {
      await onFinish({ name: name.trim(), modules })
    } catch {
      setError('Could not save. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <main className="setup">
      <h1>{step === 'name' ? 'What should we call you?' : 'What do you want to keep track of?'}</h1>
      <Panel>
        <form onSubmit={submit} noValidate>
          {step === 'name' ? (
            <Field label="Your name" value={name} maxLength={60} autoComplete="name" autoFocus error={error}
              onChange={e => setName(e.target.value)} />
          ) : (
            <>
              <p className="setup-dim">You can change this later in Settings. Keep at least one.</p>
              {/* the last one on cannot be switched off */}
              <ModuleSwitches on={modules} onChange={next => next.length && setModules(next)} />
              {error && <p className="field-error" role="alert">{error}</p>}
            </>
          )}
          <div className="setup-actions">
            {step === 'modules' && <Button type="button" key="back" onClick={() => { setError(''); setStep('name') }}>Back</Button>}
            <Button type="submit" key={step} variant="solid" disabled={busy}>{step === 'name' ? 'Next' : 'Finish'}</Button>
          </div>
        </form>
      </Panel>
      {account && (
        <p className="setup-who">
          Signed in as {account.email}
          <Button type="button" onClick={account.signOut}>Sign out</Button>
        </p>
      )}
    </main>
  )
}
