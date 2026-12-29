import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import { newItem, type Data, type Item, type Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import QuickAdd from '../quickadd/QuickAdd'
import CalendarPage from './CalendarPage'
import { lanes } from './Week'

const google = vi.hoisted(() => ({ items: [] as Item[] }))
vi.mock('../google/useGoogleItems', () => ({ useGoogleItems: () => google.items }))

const TODAY = '2026-12-30' // a Wednesday
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`))
  google.items = [newItem({ module: 'events', kind: 'event', title: 'Team sync', date: TODAY, time: 600, source: 'google', url: 'https://calendar.google.com/event?eid=1' })]
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

let store: Store
let search = ''
function Spy() { search = useLocation().search; return null }
function App({ data, path }: { data: Data; path: string }) {
  const memory = useMemoryStore(data)
  store = memory
  return (
    <StoreProvider store={memory}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}><QuickAdd /><CalendarPage /><Spy /></MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}
function data() {
  const d = sampleData(TODAY)
  d.items.push(newItem({ module: 'events', kind: 'event', title: 'Cousin visit', date: TODAY, time: 1140 }))
  return d
}
function show(path = '/calendar', d = data()) {
  render(<App data={d} path={path} />)
  return userEvent.setup()
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const day = (name: RegExp) => within(screen.getByRole('group', { name }))

it('shows classes, a Google event and a family event together on a day', () => {
  show()
  const today = day(/^Wednesday 30 December/)
  expect(today.getByRole('button', { name: /DBMS/ })).toBeInTheDocument()
  expect(today.getByRole('button', { name: /Team sync/ })).toBeInTheDocument()
  expect(today.getByRole('button', { name: /Cousin visit/ })).toBeInTheDocument()
})

it('leaves out habits and undated items', () => {
  show()
  expect(screen.queryByText('Morning walk')).not.toBeInTheDocument()
  expect(screen.queryByText('Learn guitar')).not.toBeInTheDocument()
})

it('strikes through a cancelled class, which can be restored for that date only', async () => {
  const user = show()
  const dbms = () => day(/^Wednesday 30/).getByRole('button', { name: /DBMS, 09:00/ })
  await user.click(dbms())
  await user.click(button('Cancel this class'))
  expect(store.data.logs).toContainEqual(expect.objectContaining({ date: TODAY, status: 'cancelled' }))
  expect(dbms()).toHaveClass('is-cancelled')
  await user.click(dbms())
  await user.click(button('Restore this class'))
  expect(dbms()).not.toHaveClass('is-cancelled')
})

it('edits the whole weekly class from Edit all classes', async () => {
  const user = show()
  await user.click(day(/^Wednesday 30/).getByRole('button', { name: /DBMS, 09:00/ }))
  await user.click(button('Edit all classes'))
  expect(screen.getByRole('dialog', { name: 'Edit class' })).toBeInTheDocument()
})

it('opens a Google item read-only with a link to it', async () => {
  const user = show()
  await user.click(button(/Team sync/))
  const sheet = within(screen.getByRole('dialog', { name: 'Team sync' }))
  expect(sheet.getByRole('link')).toHaveAttribute('href', 'https://calendar.google.com/event?eid=1')
  expect(sheet.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
})

it('marks exams, and says in words when something urgent is due', () => {
  const d = data()
  d.items.push(newItem({ module: 'college', kind: 'exam', title: 'Viva', date: '2026-12-31', time: 600 }))
  show('/calendar', d)
  const viva = button(/Viva/)
  expect(viva).toHaveClass('is-exam', 'is-urgent')
  expect(viva).toHaveTextContent('Exam')
  expect(viva).toHaveTextContent('Tomorrow')
})

it('reads the day from the address, ignores a bad one, and keeps it while moving', async () => {
  const user = show('/calendar?day=2027-02-10')
  expect(screen.getByRole('group', { name: /^Monday 8 February/ })).toBeInTheDocument()
  await user.click(button('Next'))
  expect(search).toBe('?day=2027-02-17')
  await user.click(button('Previous'))
  await user.click(button('Today'))
  expect(search).toBe(`?day=${TODAY}`)
})

it.each(['nonsense', '2027-02-31'])('shows this week for ?day=%s, Monday first', bad => {
  show(`/calendar?day=${bad}`)
  expect(screen.getAllByRole('group')[0]).toHaveAccessibleName(/^Monday 28 December/)
})

const many = () => {
  const d = data()
  for (const n of [1, 2, 3, 4]) d.items.push(newItem({ module: 'events', kind: 'event', title: `Thing ${n}`, date: '2027-01-02' }))
  return d
}

it('shows at most 3 per day in Month, then +N, and remembers the view', async () => {
  const user = show('/calendar', many())
  await user.click(button('Month'))
  const cell = day(/^Saturday 2 January/)
  expect(cell.getAllByRole('button', { name: /^Thing/ })).toHaveLength(3)
  await user.click(cell.getByRole('button', { name: /\+2/ }))
  expect(search).toBe('?day=2027-01-02')
  expect(within(screen.getByRole('region', { name: 'Saturday 2 January' })).getAllByRole('listitem')).toHaveLength(5)
  expect(sessionStorage.getItem('cal-view')).toBe('month')
})

it('moves between days with the arrow keys in Month', async () => {
  const user = show()
  await user.click(button('Month'))
  act(() => button(/^Choose Wednesday 30 December/).focus())
  await user.keyboard('{ArrowRight}{ArrowRight}')
  expect(button(/^Choose Friday 1 January/)).toHaveFocus()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('January 2027')
  await user.keyboard('{ArrowUp}')
  expect(button(/^Choose Friday 25 December/)).toHaveFocus()
})

it('on a phone lists the week day by day, and marks the month with the chosen day below', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const user = show('/calendar', many())
  expect(screen.queryByText('08:00')).not.toBeInTheDocument()
  expect(day(/^Wednesday 30/).getByRole('button', { name: /Team sync/ })).toBeInTheDocument()
  await user.click(button('Month'))
  expect(screen.queryByRole('button', { name: /^Thing/ })).not.toBeInTheDocument()
  await user.click(button(/^Choose Saturday 2 January.*5 items/))
  expect(within(screen.getByRole('region', { name: 'Saturday 2 January' })).getAllByRole('listitem')).toHaveLength(5)
})

it('starts a new item from an empty slot with that date and time', async () => {
  const user = show()
  await user.click(screen.getByTestId('slot-2026-12-31-14'))
  await user.type(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Quick add' }), 'Study{Enter}')
  expect(store.data.items.at(-1)).toMatchObject({ title: 'Study', date: '2026-12-31', time: 840, kind: 'event' })
})

it('puts overlapping items side by side', () => {
  expect(lanes([{ start: 540, end: 600 }, { start: 570, end: 630 }, { start: 600, end: 660 }, { start: 700, end: 760 }]))
    .toEqual([{ lane: 0, of: 2 }, { lane: 1, of: 2 }, { lane: 0, of: 2 }, { lane: 0, of: 1 }])
})

it('gives focus back to the class after Edit all classes is closed', async () => {
  const user = show()
  const dbms = day(/^Wednesday 30/).getByRole('button', { name: /DBMS, 09:00/ })
  await user.click(dbms)
  await user.click(button('Edit all classes'))
  await user.click(within(screen.getByRole('dialog', { name: 'Edit class' })).getByRole('button', { name: 'Close' }))
  expect(dbms).toHaveFocus()
})
