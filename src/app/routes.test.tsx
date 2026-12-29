import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../data/memoryStore'
import { sampleData } from '../data/sample'
import { StoreProvider } from '../data/StoreContext'
import type { ModuleId } from '../data/types'
import { AppRoutes } from './App'

function Harness({ path, modules }: { path: string; modules?: ModuleId[] }) {
  const data = sampleData('2026-12-30')
  if (modules) data.profile.modules = modules
  const store = useMemoryStore(data)
  return (
    <StoreProvider store={store}>
      <MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>
    </StoreProvider>
  )
}

it.each([
  ['/', 'Dashboard'],
  ['/calendar', 'CalendarPage'],
  ['/m/gym', 'GymPage'],
  ['/m/college', 'CollegePage'],
  ['/subject/dbms', 'SubjectPage dbms'],
  ['/tracker/reading', 'TrackerPage reading'],
  ['/settings', 'Settings'],
])('%s shows %s', (path, text) => {
  render(<Harness path={path} />)
  expect(screen.getByText(text)).toBeInTheDocument()
})

it.each(['/m/nothing', '/m/gym', '/subject/dbms'])('%s goes to the dashboard when there is nothing to show', path => {
  render(<Harness path={path} modules={[]} />)
  expect(screen.getByText('Dashboard')).toBeInTheDocument()
})
