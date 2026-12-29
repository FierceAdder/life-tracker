import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import { newItem, type Data, type Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import HabitsPage from './Page'

const TODAY = '2026-12-30' // a Wednesday

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`))
})
afterEach(() => { vi.useRealTimers() })

let store: Store

// One habit, Monday, Wednesday and Friday, made well before the 14 days shown.
function data(date = '2026-11-30'): Data {
  const walk = newItem({ module: 'habits', kind: 'habit', title: 'Walk', date, repeat: { days: [1, 3, 5], until: null } })
  return { ...sampleData(TODAY), items: [walk], logs: [] }
}

function App({ initial, fail }: { initial: Data; fail?: boolean }) {
  const memory = useMemoryStore(initial)
  store = fail ? { ...memory, save: () => Promise.reject(new Error('offline')) } : memory
  return <StoreProvider store={store}><ToastProvider><MemoryRouter><HabitsPage /></MemoryRouter></ToastProvider></StoreProvider>
}

const show = (initial = data(), fail = false) => {
  render(<App initial={initial} fail={fail} />)
  return userEvent.setup()
}
const days = () => within(screen.getByRole('list', { name: 'Walk, last 14 days' })).getAllByRole('listitem')

it('shows the last 14 days, and only planned days can be ticked', () => {
  show()
  expect(days()).toHaveLength(14)
  expect(screen.getAllByRole('button', { name: /^Walk, / })).toHaveLength(6)
  expect(screen.getByText('0 of 6 planned days')).toBeInTheDocument()
  expect(days()[0]).toHaveTextContent('Thursday, Dec 17: not planned')
  expect(days()[13]).toContainElement(screen.getByRole('button', { name: 'Walk, Wednesday, Dec 30' }))
})

it('ticks and unticks a day', async () => {
  const user = show()
  const monday = () => screen.getByRole('button', { name: 'Walk, Monday, Dec 28' })
  await user.click(monday())
  expect(monday()).toHaveAttribute('aria-pressed', 'true')
  expect(store.data.logs).toEqual([{ id: `${store.data.items[0].id}:2026-12-28`, itemId: store.data.items[0].id, date: '2026-12-28', status: 'done' }])
  expect(screen.getByText('1 of 6 planned days')).toBeInTheDocument()
  await user.click(monday())
  expect(store.data.logs).toEqual([])
})

it('does not count days before the habit was made', () => {
  show(data(TODAY))
  expect(screen.getByText('0 of 1 planned day')).toBeInTheDocument()
})

it('says nothing about missed days', () => {
  show()
  expect(screen.queryByText(/missed|streak|overdue|behind/i)).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('rolls over at midnight', () => {
  vi.useRealTimers()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${TODAY}T23:59:30`))
  show()
  act(() => vi.advanceTimersByTime(60_000))
  expect(days()[13]).toHaveTextContent('Thursday, Dec 31: not planned')
})

it('says so when a tick cannot be saved', async () => {
  const user = show(data(), true)
  await user.click(screen.getByRole('button', { name: 'Walk, Monday, Dec 28' }))
  expect(await screen.findByText('Could not save. Try again.')).toBeInTheDocument()
})

it('adds a habit with its weekdays, starting today', async () => {
  const user = show({ ...data(), items: [] })
  await user.click(screen.getByRole('button', { name: 'Add habit' }))
  await user.type(screen.getByLabelText('Title'), 'Stretch')
  await user.click(screen.getByRole('checkbox', { name: 'Wednesday' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(store.data.items[0]).toMatchObject({ module: 'habits', kind: 'habit', title: 'Stretch', date: TODAY, repeat: { days: [3], until: null } })
  expect(screen.getByText('0 of 1 planned day')).toBeInTheDocument()
})
