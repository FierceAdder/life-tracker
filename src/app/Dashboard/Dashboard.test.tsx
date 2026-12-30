import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import { newItem, type Data, type Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import Dashboard from './Dashboard'

let store: Store
let failSaves = false

function Harness({ data }: { data: Data }) {
  const memory = useMemoryStore(data)
  store = failSaves
    ? { ...memory, save: () => Promise.reject(new Error('offline')), saveProfile: () => Promise.reject(new Error('offline')) }
    : memory
  return (
    <StoreProvider store={store}>
      <ToastProvider>
        <MemoryRouter>
          <Routes><Route path="*" element={<><Dashboard /><Where /></>} /></Routes>
        </MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

const today = '2026-12-30' // a Wednesday
const data = () => sampleData(today)
const show = (d = data()) => render(<Harness data={d} />)
const region = (name: string) => within(screen.getByRole('region', { name }))
const flush = () => act(async () => {})

function wide(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener() {}, removeEventListener() {} }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-30T09:30:00'))
  failSaves = false
  wide(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shows the date, a greeting, now and next', () => {
  show()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wednesday 30 December')
  expect(screen.getByText('Good morning, Sam')).toBeInTheDocument()
  const now = region('Now')
  expect(now.getByText('DBMS')).toBeInTheDocument()
  expect(now.getByText('until 10:00')).toBeInTheDocument()
  expect(now.getByText('30 min left')).toBeInTheDocument()
  expect(now.getByText('Room 101')).toBeInTheDocument()
  expect(region('Next').getByText('Communication Skills')).toBeInTheDocument()
})

it('updates as time passes and rolls over at midnight', () => {
  show()
  act(() => { vi.advanceTimersByTime(30 * 60_000) })
  expect(region('Now').getByText('Nothing on right now')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(14 * 3_600_000) })
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Thursday 31 December')
})

it('catches up when the tab becomes visible again', () => {
  show()
  vi.setSystemTime(new Date('2026-12-30T15:10:00'))
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  expect(region('Now').getByText('Communication Skills')).toBeInTheDocument()
})

it('shows at most 3 things needing attention, says why, and links the rest to the calendar', () => {
  show()
  const list = region('Needs attention')
  expect(list.getAllByRole('listitem')).toHaveLength(3)
  expect(list.getByText('Overdue since yesterday')).toBeInTheDocument()
  expect(list.getByRole('link', { name: /^\d+ more$/ })).toHaveAttribute('href', '/calendar')
})

it('says when nothing needs attention', () => {
  const d = data()
  d.items = []
  show(d)
  expect(screen.getByText('Nothing needs attention')).toBeInTheDocument()
})

it('marks an assignment done with Undo, and gives exams no tick', async () => {
  const d = data()
  d.items = [
    newItem({ module: 'college', kind: 'assignment', title: 'Essay', areaId: 'os', date: today }),
    newItem({ module: 'college', kind: 'exam', title: 'Viva', date: today, time: 1000 }),
  ]
  show(d)
  const list = region('Needs attention')
  expect(list.queryByRole('checkbox', { name: 'Viva' })).not.toBeInTheDocument()
  fireEvent.click(list.getByRole('checkbox', { name: 'Essay' }))
  await flush()
  expect(store.data.items[0].done).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await flush()
  expect(store.data.items[0].done).toBe(false)
})

it('keeps the row and says so when marking done fails', async () => {
  failSaves = true
  show()
  fireEvent.click(region('Needs attention').getByRole('checkbox', { name: 'OS scheduling assignment' }))
  await flush()
  expect(screen.getByText('Could not save. Try again.')).toBeInTheDocument()
  expect(region('Needs attention').getByRole('checkbox', { name: 'OS scheduling assignment' })).not.toBeChecked()
})

it('opens a row on its subject page', () => {
  show()
  fireEvent.click(region('Needs attention').getByRole('button', { name: /OS scheduling/ }))
  expect(screen.getByTestId('where')).toHaveTextContent('/subject/os')
})

it('opens a card from anywhere on it, but not from its controls or while arranging', () => {
  show()
  const where = () => screen.getByTestId('where').textContent
  fireEvent.click(region('Habits').getByRole('checkbox', { name: 'Drink 2 litres of water' }))
  expect(where()).toBe('/')
  press('Edit layout')
  fireEvent.click(region('Gym').getByText('Last workout'))
  expect(where()).toBe('/')
  press('Cancel')
  fireEvent.click(region('Gym').getByText('Last workout'))
  expect(where()).toBe('/m/gym')
})

it('strikes a ticked row through in place, then lets it go', async () => {
  show()
  const box = () => region('Needs attention').queryByRole('checkbox', { name: 'OS scheduling assignment' })
  fireEvent.click(box()!)
  await flush()
  expect(box()).toBeChecked()
  expect(box()!.closest('.row')).toHaveClass('is-done')
  act(() => { vi.advanceTimersByTime(800) })
  expect(box()).not.toBeInTheDocument()
})

it('marks 14 days, naming exams for screen readers', () => {
  show()
  const days = region('Next 14 days').getAllByRole('listitem').map(li => within(li).getByRole('link'))
  expect(days).toHaveLength(14)
  expect(days[0]).toHaveAttribute('href', '/calendar?day=2026-12-30')
  expect(days[0]).toHaveAccessibleName('Today, Wednesday 30 December: nothing marked') // classes and habits are not marked
  expect(days[9]).toHaveAccessibleName('Friday 8 January: 1 exam')
})

it('ticks a habit, writing the log for that day, and unticks it', async () => {
  show()
  const box = region('Habits').getByRole('checkbox', { name: 'Drink 2 litres of water' })
  const id = `${store.data.items.find(i => i.title === 'Drink 2 litres of water')!.id}:${today}`
  fireEvent.click(box)
  await flush()
  expect(store.data.logs).toContainEqual(expect.objectContaining({ id, date: today, status: 'done' }))
  fireEvent.click(box)
  await flush()
  expect(store.data.logs.some(l => l.id === id)).toBe(false)
})

it('fills the cards, one per module and tracker, and says what belongs in an empty one', () => {
  show()
  expect(region('College').getByText('CGPA')).toBeInTheDocument()
  expect(region('Gym').getByText('1 workout this week')).toBeInTheDocument()
  expect(region('Reading list').getByText('A novel')).toBeInTheDocument()
  expect(region('Contests').getByText('Weekly coding round')).toBeInTheDocument()
})

it('gives an empty card a link to add something', () => {
  const d = data()
  d.items = []
  show(d)
  expect(region('Contests').getByRole('link', { name: 'Add a contest' })).toHaveAttribute('href', '/m/contests')
})

const cardAt = (id: string) => store.data.profile.layout!.laptop.find(c => c.i === id)!
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

it('moves the focused card with arrows, resizes with Shift, and saves on Done', async () => {
  show()
  expect(screen.queryByRole('button', { name: /Move or resize/ })).not.toBeInTheDocument()
  press('Edit layout')
  expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus()
  const handle = screen.getByRole('button', { name: 'Move or resize College' })
  fireEvent.keyDown(handle, { key: 'ArrowRight' })
  expect(screen.getByText('College moved to column 2, row 1')).toBeInTheDocument()
  fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
  expect(screen.getByText('College is now 5 columns wide and 6 rows tall')).toBeInTheDocument()
  expect(store.data.profile.layout).toBeNull()
  press('Done')
  await flush()
  expect(cardAt('college')).toMatchObject({ x: 1, w: 5 })
  expect(screen.getByRole('button', { name: 'Edit layout' })).toHaveFocus()
})

it('leaves the saved layout alone on Cancel, and restores the default on Reset', async () => {
  show()
  const nudgeCollege = () => fireEvent.keyDown(screen.getByRole('button', { name: 'Move or resize College' }), { key: 'ArrowRight' })
  press('Edit layout'); nudgeCollege(); press('Cancel')
  expect(store.data.profile.layout).toBeNull()
  press('Edit layout'); nudgeCollege(); press('Done')
  await flush()
  press('Edit layout'); press('Reset'); press('Done')
  await flush()
  expect(cardAt('college')).toMatchObject({ x: 0, y: 0, w: 4 })
})

it('stays in edit mode when saving the layout fails', async () => {
  failSaves = true
  show()
  press('Edit layout'); press('Done')
  await flush()
  expect(screen.getByText('Could not save the layout. Try again.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
})

it('on a narrow screen reorders with buttons and keeps focus', async () => {
  wide(false)
  show()
  press('Edit layout')
  const down = screen.getByRole('button', { name: 'Move College down' })
  down.focus()
  fireEvent.click(down)
  expect(down).toHaveFocus()
  expect(screen.getByText('College moved to place 2 of 9')).toBeInTheDocument()
  press('Make Gym small')
  press('Done')
  await flush()
  const phone = store.data.profile.layout!.phone
  expect(phone.map(c => c.i).slice(0, 2)).toEqual(['contests', 'college'])
  expect(phone.find(c => c.i === 'gym')!.size).toBe('small')
})

it('changes only the layout for this screen width, keeping what another device saved for the other', async () => {
  wide(false)
  show()
  const laptop = [{ i: 'gym', x: 3, y: 0, w: 4, h: 4 }]
  press('Edit layout')
  await act(() => store.saveProfile({ layout: { laptop, phone: [] } }))
  press('Make Gym small')
  press('Done')
  await flush()
  expect(store.data.profile.layout!.laptop).toEqual(laptop)
  press('Edit layout'); press('Reset'); press('Done')
  await flush()
  expect(store.data.profile.layout!.laptop).toEqual(laptop)
  expect(store.data.profile.layout!.phone.find(c => c.i === 'gym')!.size).toBe('large')
})

it('keeps focus off the page body in the same press, and leaves it alone when the save lands', async () => {
  let land = () => {}
  const d = data()
  show(d)
  const save = store.save
  store.save = (c, row) => new Promise<void>(done => { land = () => void save(c, row).then(done) })
  const box = region('Needs attention')
  fireEvent.click(box.getByRole('checkbox', { name: 'OS scheduling assignment' }))
  expect(document.activeElement).toHaveClass('dash-attention')
  const elsewhere = screen.getByRole('button', { name: 'Edit layout' })
  elsewhere.focus()
  await act(async () => land())
  expect(elsewhere).toHaveFocus()
})

it('undoes only the tick, keeping later changes, and leaves a deleted item deleted', async () => {
  show()
  const tickIt = () => fireEvent.click(region('Needs attention').getByRole('checkbox', { name: 'OS scheduling assignment' }))
  const find = () => store.data.items.find(i => i.title.startsWith('OS scheduling'))
  tickIt()
  await flush()
  await act(() => store.save('items', { ...find()!, note: 'added since' }))
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await flush()
  expect(find()).toMatchObject({ done: false, note: 'added since' })
  tickIt()
  await flush()
  await act(() => store.remove('items', find()!.id))
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  await flush()
  expect(find()).toBeUndefined()
})
