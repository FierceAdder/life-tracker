import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { useMemoryStore } from '../data/memoryStore'
import { sampleData } from '../data/sample'
import { StoreProvider, useStore } from '../data/StoreContext'
import { supabase } from '../data/supabaseClient'
import { useSupabaseStore } from '../data/supabaseStore'
import type { ModuleId, Profile } from '../data/types'
import CalendarPage from '../features/calendar/CalendarPage'
import { toDateStr } from '../lib/dates'
import SubjectPage from '../modules/college/SubjectPage'
import { MODULES } from '../modules/registry'
import TrackerPage from '../modules/tracker/Page'
import { Button, Panel, Scene, Sheet } from '../ui'
import Dashboard from './Dashboard/Dashboard'
import FirstRun from './FirstRun'
import Settings, { AccountContext, useAccount, type Account } from './Settings'
import Shell from './Shell'
import SignIn from './SignIn'
import './app.css'

// A switched-off module is hidden everywhere, including when its address is typed by hand.
function IfModuleOn({ id, children }: { id: ModuleId; children: ReactNode }) {
  return useStore().data.profile.modules.includes(id) ? children : <Navigate to="/" replace />
}

function ModulePage() {
  const { module } = useParams()
  const found = MODULES.find(m => m.id === module)
  if (!found) return <Navigate to="/" replace />
  return <IfModuleOn id={found.id}><found.Page /></IfModuleOn>
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/m/:module" element={<ModulePage />} />
        <Route path="/subject/:id" element={<IfModuleOn id="college"><SubjectPage /></IfModuleOn>} />
        <Route path="/tracker/:id" element={<TrackerPage />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

// Sample data in memory: no sign-in, no server, nothing survives a reload.
function Demo() {
  const [initial] = useState(() => sampleData(toDateStr(new Date())))
  const store = useMemoryStore(initial)
  return (
    <StoreProvider store={store}>
      {/* a plain link: signing in is outside the demo's basename */}
      <p className="app-notice">Demo, nothing is saved. <a href="/">Sign in</a></p>
      <AppRoutes />
    </StoreProvider>
  )
}

// undefined while the saved session is being read, null when signed out.
function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    const listening = supabase?.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listening?.data.subscription.unsubscribe()
  }, [])
  return session
}

function SignedInApp() {
  const session = useSession()
  const navigate = useNavigate()
  if (session === undefined) return <Loading />
  if (!session) return <SignIn />

  const signOut = async () => {
    // 'local' signs this device out even with no connection; the synced store then clears its cache.
    await supabase!.auth.signOut({ scope: 'local' })
    navigate('/')
  }
  const account: Account = {
    email: session.user.email ?? '',
    signOut,
    async deleteAccount() {
      const { error } = await supabase!.functions.invoke('delete-account')
      if (error) throw error
      await signOut()
    },
  }
  // Keyed, so that nothing from one account can show in another.
  return (
    <AccountContext key={session.user.id} value={account}>
      <SyncedApp userId={session.user.id} suggestedName={String(session.user.user_metadata.full_name ?? '')} />
    </AccountContext>
  )
}

function SyncedApp({ userId, suggestedName }: { userId: string; suggestedName: string }) {
  const store = useSupabaseStore(userId)
  return (
    <StoreProvider store={store}>
      <Gate suggestedName={suggestedName} />
    </StoreProvider>
  )
}

function Loading() {
  return <p className="app-loading" role="status">Loading your things…</p>
}

// Decides between loading, a failed load, the first run and the app.
function Gate({ suggestedName }: { suggestedName: string }) {
  const { status, data, saveProfile } = useStore()
  const navigate = useNavigate()
  const [started, setStarted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [suggest, setSuggest] = useState(false)
  const { setupDone } = data.profile

  // The first run stays up while its own save is on the way, so a failed save loses nothing typed.
  // `setupDone: false` only means a new person once the data has loaded.
  const inFirstRun = saving ? started : !setupDone && (started || status === 'ready')
  if (inFirstRun !== started) setStarted(inFirstRun)

  async function finish(patch: Pick<Profile, 'name' | 'modules'>) {
    setSaving(true)
    try {
      await saveProfile({ ...patch, setupDone: true })
      navigate('/', { replace: true })
      setSuggest(patch.modules.includes('college'))
    } finally {
      setSaving(false)
    }
  }

  const offline = status === 'offline' && (
    <p className="app-notice">Offline. Showing your last saved data; changes can't be saved.</p>
  )

  if (inFirstRun) return <>{offline}<FirstRun suggestedName={suggestedName} onFinish={finish} /></>
  if (!setupDone) return status === 'loading' ? <Loading /> : <LoadFailed />
  return (
    <>
      {offline}
      <AppRoutes />
      <Sheet open={suggest} onClose={() => setSuggest(false)} title="Add your timetable?">
        <p>Upload a photo or PDF of it, then check the subjects and classes before they are saved.</p>
        <div className="app-actions">
          <Button variant="solid" onClick={() => { setSuggest(false); navigate('/m/college') }}>Go to upload</Button>
          <Button onClick={() => setSuggest(false)}>Not now</Button>
        </div>
      </Sheet>
    </>
  )
}

function LoadFailed() {
  const account = useAccount()
  return (
    <main className="app-failed">
      <Panel>
        <h1>Your data did not load</h1>
        <p role="alert">Check your connection and try again.</p>
        <div className="app-actions">
          {/* the synced store reloads on focus, and reloading the page would fail with no connection */}
          <Button variant="solid" onClick={() => window.dispatchEvent(new Event('focus'))}>Try again</Button>
          {account && <Button onClick={account.signOut}>Sign out</Button>}
        </div>
      </Panel>
    </main>
  )
}

export default function App({ demo }: { demo?: boolean }) {
  return (
    <>
      <Scene />
      {demo ? <Demo /> : <SignedInApp />}
    </>
  )
}
