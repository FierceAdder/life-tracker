import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { visibleItems } from '../../data/selectors'
import { StoreProvider } from '../../data/StoreContext'
import { newItem, type Data, type Store } from '../../data/types'
import { occurrences } from '../../lib/occurrences'
import { ToastProvider } from '../../ui'
import TrackerPage from './Page'
import TrackerSettings from './TrackerSettings'

const TODAY = '2026-12-30'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`))
})
afterEach(() => { vi.useRealTimers() })

let store: Store

function App({ data, path }: { data: Data; path: string }) {
  store = useMemoryStore(data)
  return (
    <StoreProvider store={store}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<p>Dashboard here</p>} />
            <Route path="/settings" element={<TrackerSettings />} />
            <Route path="/tracker/:id" element={<TrackerPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}

function show(path = '/tracker/reading', data = sampleData(TODAY)) {
  render(<App data={data} path={path} />)
  return userEvent.setup()
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const titles = () => [...within(screen.getByRole('region', { name: 'Open' })).getAllByRole('list')[0].children].map(li => li.querySelector('.row-title')!.textContent)
const item = (title: string) => store.data.items.find(i => i.title === title)!

it('creates a tracker with a name and goes to it', async () => {
  const user = show('/settings')
  await user.type(screen.getByLabelText('Name'), '  Films  ')
  await user.click(button('Create tracker'))
  expect(await screen.findByRole('heading', { level: 1, name: 'Films' })).toBeInTheDocument()
  expect(store.data.areas.at(-1)).toMatchObject({ module: 'tracker', name: 'Films', hidden: false, subject: null })
})

it.each([['   ', 'Add a name'], ['reading LIST', 'You already have a tracker with this name'], ['x'.repeat(41), 'Use 40 characters or fewer']])(
  'refuses the name %j', async (name, error) => {
    const user = show('/settings')
    const field = screen.getByLabelText('Name')
    field.removeAttribute('maxlength')
    await user.type(field, name)
    await user.click(button('Create tracker'))
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(error)
    expect(store.data.areas.filter(a => a.module === 'tracker')).toHaveLength(1)
  })

it('adds an item with no date, and a dated one reaches the calendar', async () => {
  const user = show()
  await user.click(button('Add item'))
  await user.type(screen.getByLabelText('Title'), 'Essays')
  await user.click(button('Save'))
  expect(item('Essays')).toMatchObject({ module: 'tracker', kind: 'task', areaId: 'reading', date: null })
  expect(titles()).toEqual(['Return library book', 'A novel', 'Essays'])
  const calendar = occurrences(visibleItems(store.data, []), store.data.logs, TODAY, '2027-01-31')
  expect(calendar.map(o => o.item.title)).toContain('Return library book')
})

it('adds one to progress and undoes it', async () => {
  const user = show()
  await user.click(button('Add 1 to A novel'))
  expect(item('A novel').progress!.have).toBe(121)
  expect(screen.getByText('121 of 300 pages')).toBeInTheDocument()
  await user.click(button('Undo'))
  expect(item('A novel').progress!.have).toBe(120)
})

it('folds finished items away', async () => {
  const user = show()
  await user.click(screen.getByRole('checkbox', { name: 'Return library book' }))
  await waitFor(() => expect(titles()).toEqual(['A novel']))
  expect(screen.getByText('Finished (1)')).toBeInTheDocument()
})

it('renames, refusing a name another tracker has', async () => {
  const data = sampleData(TODAY)
  data.areas.push({ id: 'films', module: 'tracker', name: 'Films', hidden: false, subject: null })
  const user = show('/tracker/reading', data)
  await user.click(button('Rename'))
  const field = screen.getByLabelText('Name')
  await user.clear(field)
  await user.type(field, 'films')
  await user.click(button('Save'))
  expect(field).toHaveAccessibleDescription('You already have a tracker with this name')
  await user.clear(field)
  await user.type(field, 'Books')
  await user.click(button('Save'))
  expect(screen.getByRole('heading', { level: 1, name: 'Books' })).toBeInTheDocument()
})

it('hiding keeps the items and offers to show it again', async () => {
  const user = show()
  await user.click(button('Hide'))
  expect(screen.getByText(/is hidden/)).toHaveTextContent('Settings')
  expect(screen.queryByText('A novel')).not.toBeInTheDocument()
  expect(store.data.items.filter(i => i.areaId === 'reading')).toHaveLength(2)
  await user.click(button('Show it'))
  expect(screen.getByText('A novel')).toBeInTheDocument()
})

it('shows or hides each tracker from settings', async () => {
  const user = show('/settings')
  await user.click(button('Hide Reading list'))
  expect(store.data.areas.find(a => a.id === 'reading')!.hidden).toBe(true)
  await user.click(button('Show Reading list'))
  expect(store.data.areas.find(a => a.id === 'reading')!.hidden).toBe(false)
})

it('deletes only after confirming, naming how many items go', async () => {
  const data = sampleData(TODAY)
  data.items.push(newItem({ module: 'tracker', kind: 'task', areaId: 'reading', title: 'Old one', done: true }))
  const user = show('/tracker/reading', data)
  await user.click(button('Delete tracker'))
  const sheet = within(screen.getByRole('dialog', { name: 'Delete Reading list?' }))
  expect(sheet.getByText('Its 3 items go too. This cannot be undone.')).toBeInTheDocument()
  expect(store.data.areas.some(a => a.id === 'reading')).toBe(true)
  await user.click(sheet.getByRole('button', { name: 'Delete Reading list' }))
  expect(screen.getByText('Dashboard here')).toBeInTheDocument()
  expect(store.data.items.some(i => i.areaId === 'reading')).toBe(false)
})

it.each(['/tracker/nothing', '/tracker/dbms'])('%s says there is no such tracker', path => {
  show(path)
  expect(screen.getByRole('heading', { level: 1, name: 'This tracker does not exist' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/')
})

it('says when deleting fails, even though the page was swapped out meanwhile', async () => {
  const user = show()
  const { remove, save } = store
  // As the synced store does: the tracker goes at once and comes back when the server refuses.
  store.remove = async (c, id) => {
    const area = store.data.areas.find(a => a.id === id)!
    await remove(c, id)
    await new Promise(done => setTimeout(done))
    await save('areas', area)
    throw new Error('offline')
  }
  await user.click(button('Delete tracker'))
  await user.click(button('Delete Reading list'))
  expect(await screen.findByText('Could not delete. Check your connection and try again.', { selector: '.toast span' })).toBeInTheDocument()
})

it('keeps focus in the list when a ticked row moves to Finished', async () => {
  const user = show()
  await user.click(screen.getAllByRole('checkbox')[0])
  expect(document.activeElement).toHaveClass('life-box')
})
