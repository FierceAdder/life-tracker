import { useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router'
import { useMemoryStore } from '../data/memoryStore'
import { sampleData } from '../data/sample'
import { StoreProvider, useStore } from '../data/StoreContext'
import type { ModuleId } from '../data/types'
import CalendarPage from '../features/calendar/CalendarPage'
import { toDateStr } from '../lib/dates'
import SubjectPage from '../modules/college/SubjectPage'
import { MODULES } from '../modules/registry'
import TrackerPage from '../modules/tracker/Page'
import { Scene } from '../ui'
import Dashboard from './Dashboard/Dashboard'
import Settings from './Settings'
import Shell from './Shell'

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
      </Route>
    </Routes>
  )
}

export default function App() {
  // Sample data in memory until sign-in and sync arrive; nothing survives a reload.
  const [initial] = useState(() => sampleData(toDateStr(new Date())))
  const store = useMemoryStore(initial)
  return (
    <StoreProvider store={store}>
      <Scene />
      <AppRoutes />
    </StoreProvider>
  )
}
