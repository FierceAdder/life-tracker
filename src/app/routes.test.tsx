import { render, screen, within } from '@testing-library/react'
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

// The navigation repeats page names, so look only inside the page.
const page = () => within(screen.getByRole('main'))

it.each([
  ['/', 'Needs attention'],
  ['/calendar', 'CalendarPage'],
  ['/m/gym', 'GymPage'],
  ['/m/college', 'What is due'],
  ['/subject/dbms', 'Semester 2, 4 credits'],
  ['/tracker/reading', 'TrackerPage reading'],
  ['/settings', 'Settings'],
])('%s shows %s', (path, text) => {
  render(<Harness path={path} />)
  expect(page().getByText(text)).toBeInTheDocument()
})

it.each(['/m/nothing', '/m/gym', '/subject/dbms'])('%s goes to the dashboard when there is nothing to show', path => {
  render(<Harness path={path} modules={[]} />)
  expect(page().getByText('Needs attention')).toBeInTheDocument()
})
