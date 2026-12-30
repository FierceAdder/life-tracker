import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Data, PlanTask, Store } from '../../data/types'
import { addDays } from '../../lib/dates'
import { ToastProvider } from '../../ui'
import PlansCard from './Card'
import PlansPage from './Page'
import TodayPlan from './TodayPlan'

const TODAY = '2026-12-30'
const day = (n: number) => addDays(TODAY, n)
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)) })
afterEach(() => vi.useRealTimers())

let store: Store
function App({ data, view }: { data: Data; view: 'page' | 'today' | 'card' }) {
  store = useMemoryStore(data)
  const screenFor = view === 'page' ? <PlansPage /> : view === 'card' ? <PlansCard /> : <TodayPlan now={new Date()} />
  return <StoreProvider store={store}><ToastProvider><MemoryRouter>{screenFor}</MemoryRouter></ToastProvider></StoreProvider>
}
const show = (view: 'page' | 'today' | 'card', data = sampleData(TODAY)) => render(<App data={data} view={view} />)
const settle = () => act(async () => {})
const press = async (name: string | RegExp) => { fireEvent.click(screen.getByRole('button', { name })); await settle() }
const tick = async (name: string) => { fireEvent.click(screen.getAllByRole('checkbox', { name })[0]); await settle() }
const task = (id: string): PlanTask => store.data.plans[0].tasks.find(t => t.id === id)!
const region = (name: string) => within(screen.getByRole('region', { name }))
const undo = () => press('Undo')

const LISTS = 'Linked lists: reverse, merge, find a cycle'
const REVISE = 'Revise yesterday for 20 minutes'
const NOTES = 'Write notes on time complexity'
const LATE = 'Solve 5 two pointer problems'

it("shows today's tasks on the dashboard, keeps both of two fast ticks, and says when done", async () => {
  show('today')
  expect(screen.getAllByRole('checkbox').map(c => c.getAttribute('aria-label'))).toEqual([LISTS, REVISE, NOTES])
  expect(screen.getByRole('link', { name: '1 left over from earlier' })).toHaveAttribute('href', '/m/plans?plan=dsa')
  fireEvent.click(screen.getByRole('checkbox', { name: LISTS }))
  fireEvent.click(screen.getByRole('checkbox', { name: REVISE }))
  await settle()
  expect([task('t3').done, task('t5').done]).toEqual([[TODAY], [day(-2), day(-1), TODAY]])
  expect(screen.getByRole('checkbox', { name: LISTS })).toBeChecked()
  expect(screen.getByText(/Done for today\. Next, tomorrow/)).toBeInTheDocument()
  // Undo of the first tick leaves the second.
  fireEvent.click(screen.getAllByRole('button', { name: 'Undo' })[0])
  await settle()
  expect([task('t3').done, task('t5').done.at(-1)]).toEqual([[], TODAY])
})

it('is gone from the dashboard when Plans is off', () => {
  const data = sampleData(TODAY)
  data.profile.modules = data.profile.modules.filter(m => m !== 'plans')
  show('today', data)
  expect(screen.queryByText("Today's plan")).not.toBeInTheDocument()
})

it('has a line per plan on the card, or an invitation', () => {
  show('card')
  expect(screen.getByText('Day 4 of 28')).toBeInTheDocument()
  show('card', { ...sampleData(TODAY), plans: [] })
  expect(screen.getByRole('link', { name: 'Import a plan' })).toHaveAttribute('href', '/m/plans?import=1')
})

it('moves one late task to today, and back', async () => {
  show('page')
  await press(`Move to today: ${LATE}`)
  expect(task('t2')).toMatchObject({ from: TODAY, to: TODAY })
  await undo()
  expect(task('t2')).toMatchObject({ from: day(-1), to: day(-1) })
})

it('moves everything left by the days behind', async () => {
  show('page')
  await press('Move the rest of the plan')
  expect([task('t2').to, task('t6').to, task('t1').to, task('t5').from, task('t5').to]).toEqual([TODAY, day(2), day(-3), day(-3), day(25)])
  await undo()
  expect([task('t2').to, task('t6').to, task('t5').to]).toEqual([day(-1), day(1), day(24)])
})

it('ticks a repeating task one day at a time, never ahead', async () => {
  show('page')
  await press('Previous day')
  expect(region('Yesterday').getByRole('checkbox', { name: REVISE })).toBeChecked()
  fireEvent.click(region('Yesterday').getByRole('checkbox', { name: REVISE }))
  await settle()
  expect(task('t5').done).toEqual([day(-2)])
  await press('Back to today')
  expect(region('Today').getByRole('checkbox', { name: REVISE })).not.toBeChecked()
  await press('Next day')
  expect(region('Tomorrow').queryByRole('checkbox')).not.toBeInTheDocument()
})

it('puts a plan away and brings it back', async () => {
  show('page')
  await press('Edit plan')
  await press('Put away')
  expect(store.data.plans[0].ended).toBe(true)
  await press('Bring back Learn data structures in 4 weeks')
  expect(store.data.plans[0].ended).toBe(false)
})

it('deletes a plan and undoes it', async () => {
  show('page')
  await press('Edit plan')
  await press('Delete plan')
  expect(store.data.plans).toEqual([])
  await undo()
  expect(store.data.plans[0].tasks).toHaveLength(9)
})

it("changes a task's kind of time, keeping its ticks on Undo, and links its note", async () => {
  show('page')
  fireEvent.click(screen.getAllByRole('button', { name: LISTS })[0])
  fireEvent.change(screen.getByLabelText('When'), { target: { value: 'window' } })
  fireEvent.change(screen.getByLabelText('Until'), { target: { value: day(5) } })
  fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'See https://example.com/a, then javascript:alert(1)' } })
  await press('Save')
  expect(task('t3')).toMatchObject({ from: TODAY, to: day(5) })
  const link = region('Within a period').getByRole('link')
  expect(link).toHaveAttribute('href', 'https://example.com/a')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await tick(LISTS)
  fireEvent.click(screen.getAllByRole('button', { name: 'Undo' })[0]) // the edit, not the tick
  await settle()
  expect(task('t3')).toMatchObject({ from: TODAY, to: TODAY, note: '', done: [TODAY] })
})
