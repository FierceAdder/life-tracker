import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMemo } from 'react'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Data, Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import QuickAdd from './QuickAdd'

const TODAY = '2026-12-30' // a Wednesday
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`))
})
afterEach(() => vi.useRealTimers())

let store: Store
function App({ data, save }: { data: Data; save?: (real: Store['save']) => Store['save'] }) {
  const memory = useMemoryStore(data)
  const wrapped = useMemo(() => (save ? save(memory.save) : memory.save), [memory.save, save])
  store = memory
  return (
    <StoreProvider store={{ ...memory, save: wrapped }}>
      <ToastProvider>
        <input aria-label="Other field" />
        <QuickAdd />
      </ToastProvider>
    </StoreProvider>
  )
}
function show(data = sampleData(TODAY), save?: (real: Store['save']) => Store['save']) {
  render(<App data={data} save={save} />)
  return userEvent.setup()
}
const box = () => screen.getByRole('textbox', { name: 'Quick add' })
const added = () => store.data.items.slice(sampleData(TODAY).items.length)
const button = (name: string) => screen.getByRole('button', { name })

it('shows how the line was read before saving', async () => {
  const user = show()
  await user.type(box(), 'DBMS assignment Friday 5pm')
  expect(screen.getByLabelText('Title')).toHaveValue('DBMS assignment')
  expect(screen.getByLabelText(/^Day/)).toHaveValue('2027-01-01')
  expect(screen.getByText('Friday')).toBeInTheDocument()
  expect(screen.getByLabelText('Time')).toHaveValue('17:00')
  expect(screen.getByLabelText('Goes to')).toHaveValue('college')
  expect(screen.getByLabelText('Subject')).toHaveValue('dbms')
  expect(added()).toHaveLength(0)
})

it('saves with Enter, clears, keeps focus, and can be undone', async () => {
  const user = show()
  await user.type(box(), 'DBMS assignment Friday 5pm{Enter}')
  expect(added()).toMatchObject([{ title: 'DBMS assignment', date: '2027-01-01', time: 1020, kind: 'assignment', module: 'college', areaId: 'dbms' }])
  expect(box()).toHaveValue('')
  expect(box()).toHaveFocus()
  expect(screen.getByText('Added to DBMS, Friday 17:00')).toBeInTheDocument()
  await user.click(button('Undo'))
  expect(added()).toHaveLength(0)
})

it('names the module for an item with no date', async () => {
  const user = show()
  await user.type(box(), 'learn chess someday{Enter}')
  expect(screen.getByText('Added to Side quests')).toBeInTheDocument()
})

it('lets each part be changed, and a change by hand survives more typing', async () => {
  const user = show()
  await user.type(box(), 'buy charger Friday')
  await user.clear(screen.getByLabelText('Title'))
  await user.type(screen.getByLabelText('Title'), 'Charger')
  fireEvent.change(screen.getByLabelText(/^Day/), { target: { value: '2027-01-04' } })
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '09:30' } })
  await user.selectOptions(screen.getByLabelText('Goes to'), 'college')
  await user.selectOptions(screen.getByLabelText('Subject'), 'os')
  await user.type(box(), ' 5pm')
  await user.click(button('Save'))
  expect(added()).toMatchObject([{ title: 'Charger', date: '2027-01-04', time: 570, module: 'college', kind: 'assignment', areaId: 'os' }])
})

it.each([
  ['goals', 'goal'], ['quests', 'quest'], ['contests', 'contest'], ['college', 'assignment'],
])('moving to %s makes it a %s', async (module, kind) => {
  const user = show()
  await user.type(box(), 'something')
  await user.selectOptions(screen.getByLabelText('Goes to'), module)
  await user.type(box(), '{Enter}')
  expect(added()).toMatchObject([{ module, kind }])
})

it('offers only modules that are on, without gym or habits, and falls back to events', async () => {
  const data = sampleData(TODAY)
  data.profile.modules = ['events', 'goals', 'habits', 'gym']
  const user = show(data)
  await user.type(box(), 'codeforces tomorrow')
  const goes = screen.getByLabelText('Goes to')
  expect([...goes.querySelectorAll('option')].map(o => o.value)).toEqual(['events', 'goals'])
  expect(goes).toHaveValue('events')
  await user.type(box(), '{Enter}')
  expect(added()).toMatchObject([{ module: 'events', kind: 'event', areaId: null }])
})

it('does not save an empty title', async () => {
  const user = show()
  await user.type(box(), 'Friday{Enter}')
  expect(screen.getByText('Add a few words')).toBeInTheDocument()
  expect(box()).toHaveValue('Friday')
  expect(added()).toHaveLength(0)
})

it('keeps the text when saving fails, and a retry creates one item', async () => {
  const ids: string[] = []
  let fail = true
  const save = (real: Store['save']): Store['save'] => async (c, row) => {
    ids.push(row.id)
    if (fail) throw new Error('offline')
    await real(c, row)
  }
  const user = show(sampleData(TODAY), save)
  await user.type(box(), 'buy charger{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Check your connection and try again.")
  expect(box()).toHaveValue('buy charger')
  fail = false
  await user.type(box(), '{Enter}')
  expect(ids).toHaveLength(2)
  expect(ids[1]).toBe(ids[0])
  expect(added()).toHaveLength(1)
})

it('saves once when Save is pressed twice', async () => {
  let release = () => {}
  let calls = 0
  const save = (real: Store['save']): Store['save'] => (c, row) => {
    calls++
    return new Promise<void>(r => { release = r }).then(() => real(c, row))
  }
  const user = show(sampleData(TODAY), save)
  await user.type(box(), 'buy charger')
  await user.dblClick(button('Save'))
  expect(calls).toBe(1)
  await act(async () => release())
  expect(added()).toHaveLength(1)
})

it('focuses the box on /, but not while typing elsewhere', async () => {
  const user = show()
  await user.keyboard('/')
  expect(box()).toHaveFocus()
  expect(box()).toHaveValue('')
  await user.type(screen.getByLabelText('Other field'), 'a/b')
  expect(screen.getByLabelText('Other field')).toHaveValue('a/b')
})

it('Escape hides the reading and keeps the text', async () => {
  const user = show()
  await user.type(box(), 'buy charger{Escape}')
  expect(screen.queryByLabelText('Goes to')).not.toBeInTheDocument()
  expect(box()).toHaveValue('buy charger')
})

it('opens in a sheet for the Add button, focused, and closes after saving so Undo can be pressed', async () => {
  const user = show()
  act(() => { window.dispatchEvent(new Event('quickadd:open')) })
  expect(screen.getByRole('dialog', { name: 'Add' })).toBeInTheDocument()
  expect(box()).toHaveFocus()
  await user.type(box(), 'buy charger{Enter}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(button('Undo')).toBeInTheDocument()
})

it('does not save while the day is half typed', async () => {
  const user = show()
  await user.type(box(), 'Call home Friday')
  Object.defineProperty(screen.getByLabelText(/^Day/), 'validity', { value: { badInput: true } })
  await user.click(button('Save'))
  expect(screen.getByRole('alert')).toHaveTextContent('Enter the whole day and time')
  expect(added()).toHaveLength(0)
})

it("picks this semester's subject when two semesters share a name", async () => {
  const data = sampleData(TODAY)
  const dbms = data.areas.find(a => a.id === 'dbms')!
  data.areas.unshift({ ...dbms, id: 'old-dbms', subject: { ...dbms.subject!, semester: 1 } })
  const user = show(data)
  await user.type(box(), 'DBMS assignment Friday{Enter}')
  expect(added()).toMatchObject([{ areaId: 'dbms' }])
})
