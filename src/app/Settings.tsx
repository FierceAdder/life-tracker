import { createContext, useContext, useState, type FormEvent } from 'react'
import { useStore } from '../data/StoreContext'
import type { Data } from '../data/types'
import GooglePanel from '../features/google/GooglePanel'
import { toDateStr } from '../lib/dates'
import { MODULES } from '../modules/registry'
import TrackerSettings from '../modules/tracker/TrackerSettings'
import { Button, Field, Panel, Sheet, useToast } from '../ui'
import ModuleSwitches from './ModuleSwitches'
import './settings.css'

export type Account = { email: string; signOut: () => Promise<void>; deleteAccount: () => Promise<void> }
/** null in the demo, which has no account and no server. */
export const AccountContext = createContext<Account | null>(null)
export const useAccount = () => useContext(AccountContext)

function download(data: Data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, ...data }, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `life-tracker-${toDateStr(new Date())}.json`
  link.click()
  // later, so the browser has started reading the file
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Settings() {
  const store = useStore()
  const toast = useToast()
  const account = useAccount()
  const { profile } = store.data
  const [deleting, setDeleting] = useState(false)

  return (
    <div className="settings">
      <h1>Settings</h1>

      <Panel title="Modules">
        <p className="settings-dim">Switching a module off hides it and keeps its data. Switch it on to get it back.</p>
        <ModuleSwitches on={profile.modules}
          onChange={modules => store.saveProfile({ modules }).catch(() => toast('Could not save. Try again.'))} />
      </Panel>

      <TrackerSettings />

      {MODULES.map(m => m.Settings && profile.modules.includes(m.id) && <m.Settings key={m.id} />)}

      {account ? <GooglePanel /> : (
        <Panel title="Google Calendar"><p className="settings-dim">Not part of the demo. Sign in to connect it.</p></Panel>
      )}

      <Panel title="Your data">
        <p className="settings-dim">Download everything you have saved here as one JSON file. Google Calendar events are not included.</p>
        <div className="settings-actions">
          <Button onClick={() => download(store.data)}>Export</Button>
          {account && <Button variant="danger" onClick={() => setDeleting(true)}>Delete account</Button>}
        </div>
      </Panel>

      <Panel title="Account">
        {account ? (
          <>
            <dl className="settings-facts">
              <dt>Name</dt><dd>{profile.name}</dd>
              <dt>Email</dt><dd>{account.email}</dd>
            </dl>
            <div className="settings-actions"><Button onClick={account.signOut}>Sign out</Button></div>
          </>
        ) : (
          <p className="settings-dim">This is the demo. Nothing is saved. <a href="/">Sign in</a></p>
        )}
      </Panel>

      {account && deleting && <DeleteAccount account={account} onClose={() => setDeleting(false)} />}
    </div>
  )
}

function DeleteAccount({ account, onClose }: { account: Account; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || typed !== 'DELETE') return
    setBusy(true)
    setFailed(false)
    try {
      await account.deleteAccount()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={() => { if (!busy) onClose() }} title="Delete your account?">
      <p>This deletes your account and everything in it: subjects, classes, habits, workouts, trackers and settings. Google Calendar is disconnected, and your events stay in Google.</p>
      <p className="settings-gap">It cannot be undone. Export your data first if you want a copy.</p>
      <form onSubmit={submit} className="settings-delete">
        <Field label="Type DELETE to confirm" value={typed} autoComplete="off" autoCapitalize="characters" autoFocus
          onChange={e => setTyped(e.target.value)} />
        {failed && <p className="field-error" role="alert">Your account was not deleted. Check your connection and try again.</p>}
        <div className="settings-actions">
          <Button type="submit" variant="danger" disabled={busy || typed !== 'DELETE'}>Delete everything</Button>
          <Button type="button" disabled={busy} onClick={onClose}>Keep my account</Button>
        </div>
      </form>
    </Sheet>
  )
}
