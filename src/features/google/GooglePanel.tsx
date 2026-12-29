import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { supabase } from '../../data/supabaseClient'
import type { ModuleId, Profile } from '../../data/types'
import { Button, Panel, Row, useToast } from '../../ui'
import { connectGoogle, disconnectGoogle, loadCalendars, loadEvents, useGoogle, useGoogleItems } from './useGoogleItems'
import './google.css'

type Calendar = Profile['googleCalendars'][number]

const CONTESTS = /contest|codeforces|leetcode|codechef|atcoder/i
const RETURNED = {
  connected: 'Google Calendar connected. Switch on the calendars you want to see.',
  failed: 'Google Calendar was not connected. Try again.',
}

export default function GooglePanel() {
  const store = useStore()
  const toast = useToast()
  const google = useGoogle()
  useGoogleItems() // so switching a calendar on fetches its events while this screen is open
  const saved = store.data.profile.googleCalendars

  // What Google sent us back with. Read once, then taken out of the address.
  const [params, setParams] = useSearchParams()
  const [returned] = useState(() => params.get('google'))
  useEffect(() => {
    if (params.has('google')) setParams(p => { p.delete('google'); return p }, { replace: true })
  }, [params, setParams])

  useEffect(() => { void loadCalendars() }, [])

  async function save(googleCalendars: Calendar[]) {
    try {
      await store.saveProfile({ googleCalendars })
    } catch {
      toast('Could not save your calendar choices.')
    }
  }

  // New calendars arrive switched off; the choices already made are kept.
  useEffect(() => {
    if (!google.calendars || store.status !== 'ready') return
    const next = google.calendars.map(({ id, name }): Calendar => {
      const old = saved.find(c => c.id === id)
      return { id, name, module: old?.module ?? (CONTESTS.test(name) ? 'contests' : 'events'), shown: old?.shown ?? false }
    })
    if (JSON.stringify(next) !== JSON.stringify(saved)) void save(next)
    // Only when Google's list arrives: a failed save must not retry in a loop.
  }, [google.calendars, store.status])

  const change = (id: string, patch: Partial<Calendar>) => save(saved.map(c => (c.id === id ? { ...c, ...patch } : c)))
  const connect = () => connectGoogle().catch(() => toast('Could not start connecting. Try again.'))
  const named = (id: string) => saved.find(c => c.id === id)?.name ?? id

  async function refresh() {
    await loadCalendars()
    await loadEvents()
  }

  async function disconnect() {
    try {
      const { revoked } = await disconnectGoogle()
      if (!revoked) toast('Disconnected here. Also remove access in your Google account.')
      await save([])
    } catch {
      toast('Could not disconnect. Try again.')
    }
  }

  const { connection } = google
  const signedOut = !supabase || connection === 'signed_out'
  const connected = connection === 'connected' || connection === 'reconnect' || connection === 'error'

  return (
    <Panel title="Google Calendar">
      <div className="google-body">
        {returned === 'connected' && connection !== 'reconnect' && <p role="status">{RETURNED.connected}</p>}
        {returned === 'failed' && <p role="alert">{RETURNED.failed}</p>}

        {signedOut ? <p className="google-dim">Sign in to connect Google Calendar.</p>
          : connection === 'unknown' ? <p className="google-dim">Checking…</p>
          : connection === 'not_connected' ? (
            <>
              <p className="google-dim">See your calendar events here. Read only: nothing in your calendar changes.</p>
              <div className="google-actions"><Button variant="solid" onClick={connect} disabled={!google.startUrl}>Connect Google Calendar</Button></div>
            </>
          ) : (
            <>
              {connection === 'reconnect' && (
                <>
                  <p role="alert">Google Calendar disconnected. Connect again.</p>
                  <div className="google-actions"><Button variant="solid" onClick={connect}>Connect again</Button></div>
                </>
              )}
              {connection === 'error' && <p role="alert">Could not reach Google Calendar. Try Refresh.</p>}
              {google.failed.map(id => <p key={id} role="alert">Could not load {named(id)}. Try Refresh.</p>)}
              {google.cut.map(id => <p key={id} className="google-dim">{named(id)} has more than 2,500 events, so only the first 2,500 are shown.</p>)}

              {saved.length > 0 && (
                <ul className="google-list">
                  {saved.map(c => (
                    <li key={c.id}>
                      <Row title={c.name} done={c.shown} onToggle={() => change(c.id, { shown: !c.shown })} />
                      <select className="input" aria-label={`Module for ${c.name}`} value={c.module}
                        onChange={e => change(c.id, { module: e.target.value as ModuleId })}>
                        <option value="contests">Contests</option>
                        <option value="events">Events</option>
                      </select>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

        {connected && (
          <div className="google-actions">
            <Button onClick={refresh} disabled={google.busy}>Refresh</Button>
            <Button variant="danger" onClick={disconnect}>Disconnect</Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
