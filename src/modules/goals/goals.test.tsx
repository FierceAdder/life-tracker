import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Item, Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import GoalsCard from './Card'
import GoalsPage from './Page'

const TODAY = '2026-12-30'
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)) })
afterEach(() => vi.useRealTimers())

let store: Store
function App({ card }: { card?: boolean }) {
  store = useMemoryStore(sampleData(TODAY))
  return <StoreProvider store={store}><ToastProvider><MemoryRouter>{card ? <GoalsCard /> : <GoalsPage />}</MemoryRouter></ToastProvider></StoreProvider>
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const goal = (title: string): Item => store.data.items.find(i => i.title === title)!
const settle = () => act(async () => {})

it('groups goals by part of life and shows one part on request', () => {
  render(<App />)
  expect(['Study', 'Career', 'Fitness'].every(n => screen.getByRole('region', { name: n }))).toBe(true)
  press(/^Fitness/)
  expect(screen.queryByRole('region', { name: 'Study' })).not.toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Run 5 km faster' })).toHaveAttribute('aria-valuenow', '43')
  press(/^Fitness/)
  expect(screen.getByRole('region', { name: 'Study' })).toBeInTheDocument()
})

it('adds a goal with steps, ticks one, and finishes at the last', async () => {
  render(<App />)
  press('Add goal'); type('Title', 'Learn to cook')
  fireEvent.click(within(screen.getByRole('group', { name: 'Parts of life' })).getByRole('button', { name: 'Skills' }))
  press('Steps'); press('Save')
  expect(screen.getByText('Add at least one step')).toBeInTheDocument()
  type('New step', 'Rice'); press('Add step'); type('New step', 'Dal'); press('Save')
  await settle()
  expect(goal('Learn to cook')).toMatchObject({ progress: null, goal: { aspect: 'Skills', steps: [{ text: 'Rice', done: false }, { text: 'Dal', done: false }] } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Rice' })); await settle()
  expect(screen.getByRole('progressbar', { name: 'Learn to cook' })).toHaveAttribute('aria-valuetext', '1 of 2 steps')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Dal' })); await settle()
  expect(goal('Learn to cook').done).toBe(false) // never by itself
  press('Mark Learn to cook done')
  await waitFor(() => expect(goal('Learn to cook').done).toBe(true))
})

it('takes any new count, remembers it, and undoes it', async () => {
  render(<App />)
  press('Update Solve practice problems')
  type('New count for Solve practice problems', '20'); press('Save'); await settle()
  expect(goal('Solve practice problems')).toMatchObject({ progress: { have: 20 } })
  expect(goal('Solve practice problems').goal!.history.at(-1)).toEqual({ date: TODAY, have: 20 })
  press('Undo'); await settle()
  expect(goal('Solve practice problems').progress!.have).toBe(12)
})

it('counts down, and keeps details when a goal is edited', async () => {
  render(<App />)
  expect(screen.queryByRole('button', { name: 'Add 1 to Run 5 km faster' })).not.toBeInTheDocument()
  press(/^Run 5 km faster/)
  type('Target', '32'); press('Save')
  expect(screen.getByText('Must differ from the start')).toBeInTheDocument()
  type('Target', '24'); press('Save'); await settle()
  expect(goal('Run 5 km faster')).toMatchObject({ progress: { have: 29, target: 24 }, goal: { from: 32, aspect: 'Fitness' } })
  expect(goal('Run 5 km faster').goal!.history).toHaveLength(4)
})

it('shows every part of life on the dashboard card, with the next step', () => {
  render(<App card />)
  expect(['Study', 'Career', 'Fitness', '3 of 10 lessons'].every(t => screen.getByText(t))).toBe(true)
})
