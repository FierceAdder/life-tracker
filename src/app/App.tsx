import { isAuthRetryableFetchError, type User } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { useMemoryStore } from '../data/memoryStore'
import { sampleData } from '../data/sample'
import { StoreProvider, useStore } from '../data/StoreContext'
import { storedUser, supabase } from '../data/supabaseClient'
import { hasCachedData, useSupabaseStore } from '../data/supabaseStore'
import type { ModuleId, Profile } from '../data/types'
import CalendarPage from '../features/calendar/CalendarPage'
import { toDateStr } from '../lib/dates'
import SubjectPage from '../modules/college/SubjectPage'
import { clearUnsaved, hasUnsaved } from '../modules/gym/drafts'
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

// Who is using the app. `signedIn` is false when the sign-in has expired and the server cannot be
// reached to renew it: their saved data shows read-only. supabase-js keeps trying by itself.
type Who = { user: User; signedIn: boolean }

function savedWho(): Who | null {
  const user = storedUser()
  return user && hasCachedData(user.id) ? { user, signedIn: false } : null
}

// undefined while the saved session is being read, null when signed out.
function useSession() {
  const [who, setWho] = useState<Who | null | undefined>(() => {
    if (!supabase) return null
    // With no connection at all, do not wait for supabase-js to give up (about half a minute).
    return (!navigator.onLine && savedWho()) || undefined
  })
  useEffect(() => {
    let latest = 0
    const listening = supabase?.auth.onAuthStateChange((event, session) => {
      const mine = ++latest
      if (session) return setWho({ user: session.user, signedIn: true })
      if (event !== 'INITIAL_SESSION' || !savedWho()) return setWho(null)
      // No session at start also means "could not refresh". Only the error tells the two apart.
      void supabase!.auth.getSession().then(({ data, error }) => {
        if (mine !== latest) return
        if (data.session) setWho({ user: data.session.user, signedIn: true })
        else setWho(isAuthRetryableFetchError(error) ? savedWho() : null)
      })
    })
    return () => listening?.data.subscription.unsubscribe()
  }, [])
  return who
}

function SignedInApp() {
  const who = useSession()
  const navigate = useNavigate()
  if (who === undefined) return <Loading />
  if (!who) return <SignIn />
  const { user, signedIn } = who

  const leave = async () => {
    // 'local' signs this device out even with no connection; the synced store then clears its cache.
    await supabase!.auth.signOut({ scope: 'local' })
    clearUnsaved(user.id)
    navigate('/')
  }
  const signOut = async () => {
    if (hasUnsaved(user.id) && !window.confirm('Some gym sets are not saved yet. Signing out deletes them. Sign out?')) return
    await leave()
  }
  const account: Account = {
    email: user.email ?? '',
    signOut,
    async deleteAccount() {
      const { error } = await supabase!.functions.invoke('delete-account')
      if (error) throw error
      await leave()
    },
  }
  // Keyed, so that nothing from one account can show in another.
  return (
    <AccountContext key={user.id} value={account}>
      <SyncedApp userId={user.id} signedIn={signedIn} suggestedName={String(user.user_metadata.full_name ?? '')} />
    </AccountContext>
  )
}

function SyncedApp({ userId, signedIn, suggestedName }: { userId: string; signedIn: boolean; suggestedName: string }) {
  const store = useSupabaseStore(userId, signedIn)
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
