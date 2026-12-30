import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Data, Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import GymCard from './Card'
import exercises from './exercises.json'
import GymPage from './Page'
import { planRows, type PlanDay } from './planRows'
import { SPLITS } from './splits'

const TODAY = '2026-12-30' // a Wednesday
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)); localStorage.clear() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

let store: Store
function App({ data, path, card }: { data: Data; path: string; card?: boolean }) {
  store = useMemoryStore(data)
  return <StoreProvider store={store}><ToastProvider><MemoryRouter initialEntries={[path]}>{card ? <GymCard /> : <GymPage />}</MemoryRouter></ToastProvider></StoreProvider>
}
const show = (path = '/m/gym', data = sampleData(TODAY), card = false) => render(<App data={data} path={path} card={card} />)
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const names = () => store.data.routines.map(r => r.name)

it('has only exercises from the list in the ready-made splits, one workout a day', () => {
  const known = new Set(exercises.map(e => e.id))
  for (const s of SPLITS) {
    expect(s.days.flatMap(d => d.exercises).filter(x => !known.has(x.exerciseId!))).toEqual([])
    const on = s.days.flatMap(d => d.weekdays)
    expect([new Set(on).size, `${on.length} days`]).toEqual([on.length, s.about])
  }
})

it('makes rows: keeps the id of a routine with that name, adds unknown exercises once, merges doubles', () => {
  const x = (written: string, exerciseId: string | null = null) => ({ exerciseId, written, muscle: 'chest', sets: 3, reps: '' })
  const days: PlanDay[] = [{ name: 'full BODY', weekdays: [1], exercises: [x('Sled'), x('sled '), x('Bench', 'b')] }, { name: 'B', weekdays: [], exercises: [x('SLED')] }]
  const rows = planRows(days, [], sampleData(TODAY).routines)
  expect(rows.customExercises).toHaveLength(1)
  const own = rows.customExercises[0].id
  expect(rows.routines[0]).toEqual({ id: 'full-body', name: 'full BODY', exercises: [{ exerciseId: own, sets: 6 }, { exerciseId: 'b', sets: 3 }] })
  expect(rows.plan).toMatchObject({ kind: 'week', week: [null, 'full-body', null, null, null, null, null] })
  expect(planRows([days[1]], [], []).plan.kind).toBe('order')
})

it('sets up a common split, shows it on the dashboard and starts what is due', async () => {
  const view = show()
  press('Set up a plan')
  press(/^Push, pull, legs 6 days/)
  expect(screen.getByLabelText('Wednesday')).toHaveDisplayValue('Legs')
  fireEvent.change(screen.getByLabelText('Wednesday'), { target: { value: 'full-body' } })
  press('Save plan')
  await waitFor(() => expect(store.data.profile.gymPlan?.week[3]).toBe('full-body'))
  expect(names()).toEqual(['Full body', 'Push', 'Pull', 'Legs'])
  expect(screen.getByText('Today: Full body planned')).toBeInTheDocument()
  view.unmount()

  show('/', store.data, true)
  expect(screen.getByText('Full body today')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Trained on 2 days in the last 14 weeks.' })).toBeInTheDocument()
  press('Start Full body')
  await waitFor(() => expect(store.data.workouts.at(-1)).toMatchObject({ routineId: 'full-body', endedAt: null }))
  expect(screen.getByRole('link', { name: 'Continue' })).toBeInTheDocument()
})

it('runs a plan in order, and removes it with Undo', async () => {
  const data = sampleData(TODAY)
  data.routines.push({ id: 'arms', name: 'Arms', exercises: [] })
  data.profile.gymPlan = { kind: 'order', week: Array(7).fill(null), order: ['full-body', 'arms'] }
  show('/m/gym?plan=1', data)
  press('Move Arms up'); press('Save plan')
  await waitFor(() => expect(store.data.profile.gymPlan!.order).toEqual(['arms', 'full-body']))
  expect(screen.getAllByText('Arms is next')).toHaveLength(1)
  press('Edit plan'); press('Remove plan')
  await waitFor(() => expect(store.data.profile.gymPlan).toBe(null))
  press('Undo')
  await waitFor(() => expect(store.data.profile.gymPlan!.order).toHaveLength(2))
})

it('shows the figure and heatmap on the card before any workout', () => {
  const data = sampleData(TODAY)
  data.workouts = []
  show('/', data, true)
  expect(screen.getByRole('link', { name: 'Set up your plan' })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /Trained on 0 days/ })).toBeInTheDocument()
})

it('imports a pasted plan only after it was checked', async () => {
  const answer = { preview: null, days: [{ name: 'Push', weekdays: [3], exercises: [
    { exerciseId: 'Barbell_Squat', written: 'Squats', muscle: 'quadriceps', sets: 4, reps: '5' }, { exerciseId: null, written: 'Sled drag', muscle: 'quadriceps', sets: 3, reps: '' }] }] }
  const asked = vi.fn(async (..._: unknown[]) => ({ json: async () => answer }))
  vi.stubGlobal('fetch', asked)
  show('/m/gym?import=1')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Push: squats 4x5' } })
  press('Read it')
  await screen.findByRole('heading', { name: 'Check your plan' })
  expect(asked.mock.calls[0][0]).toBe('/api/workout-plan')
  expect(names()).toEqual(['Full body'])
  await screen.findByText('Written as “Squats”')
  fireEvent.change(screen.getByLabelText('Sets of Barbell Squat'), { target: { value: '5' } })
  fireEvent.click(within(screen.getByRole('group', { name: 'Days for Push' })).getByRole('button', { name: 'Friday' }))
  press('Save')
  await waitFor(() => expect(store.data.profile.gymPlan).not.toBe(null))
  const push = store.data.routines.find(r => r.name === 'Push')!
  expect(push.exercises[0]).toEqual({ exerciseId: 'Barbell_Squat', sets: 5, reps: '5' })
  expect(store.data.profile.customExercises).toMatchObject([{ id: push.exercises[1].exerciseId, name: 'Sled drag', muscles: ['quadriceps'] }])
  expect(store.data.profile.gymPlan!.week).toEqual([null, null, null, push.id, null, push.id, null])
})

it('says why a document could not be read', async () => {
  vi.stubGlobal('fetch', async () => ({ json: async () => ({ error: 'not_plan' }) }))
  show('/m/gym?import=1')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } })
  press('Read it')
  expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't find a workout plan")
})
