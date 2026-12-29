import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMemo } from 'react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Data, Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import GymPage from './Page'

const TODAY = '2026-12-30' // a Wednesday
const SQUAT = 'Barbell Squat'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`))
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

let store: Store
let offline = false

function App({ data, path }: { data: Data; path: string }) {
  const memory = useMemoryStore(data)
  const flaky = useMemo<Store>(() => ({
    ...memory,
    save: (c, row) => (offline ? Promise.reject(new Error('offline')) : memory.save(c, row)),
  }), [memory])
  store = flaky
  return (
    <StoreProvider store={flaky}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}><GymPage /></MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}

function show(data = sampleData(TODAY), path = '/m/gym') {
  offline = false
  const view = render(<App data={data} path={path} />)
  return { ...view, user: userEvent.setup() }
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const tick = (set: number, exercise = SQUAT) => screen.getByRole('checkbox', { name: `${exercise} set ${set} done` })
const open = () => store.data.workouts.find(w => w.endedAt === null)!
const panel = (name: string | RegExp) => within(screen.getByRole('region', { name }))

async function start(data?: Data) {
  const view = show(data)
  await view.user.click(button('Start Full body'))
  await screen.findByRole('region', { name: SQUAT })
  return view
}

describe('workout', () => {
  it('starts a routine with last time filled in, and only one at a time', async () => {
    const { user } = await start()
    expect(input(`${SQUAT} set 3 weight`).value).toBe('62.5')
    expect(input(`${SQUAT} set 3 reps`).value).toBe('8')
    expect(input(`${SQUAT} set 1 weight`)).toHaveAttribute('inputmode', 'decimal')
    await user.click(button('Back to gym'))
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Start/ })).not.toBeInTheDocument()
  })

  it('saves a tick at once, so a reload continues it', async () => {
    const { user, unmount } = await start()
    await user.click(tick(1))
    expect(open().sets[0].done).toBe(true)
    unmount()
    const { user: again } = show(store.data)
    await again.click(await screen.findByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('checkbox', { name: `${SQUAT} set 1 done` })).toBeChecked()
  })

  it('keeps a tick that could not be saved, through a reload, and retries', async () => {
    const { user, unmount } = await start()
    offline = true
    await user.click(tick(1))
    expect(await screen.findByText('Not saved yet')).toBeInTheDocument()
    expect(tick(1)).toBeChecked()
    unmount()
    const { user: again } = show(store.data)
    await again.click(await screen.findByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('checkbox', { name: `${SQUAT} set 1 done` })).toBeChecked()
    await again.click(button('Retry'))
    expect(open().sets[0].done).toBe(true)
    expect(screen.queryByText('Not saved yet')).not.toBeInTheDocument()
  })

  it('retries an unsaved tick on the next change', async () => {
    const { user } = await start()
    offline = true
    await user.click(tick(1))
    offline = false
    await user.click(tick(2))
    expect(open().sets.filter(s => s.done)).toHaveLength(2)
    expect(screen.queryByText('Not saved yet')).not.toBeInTheDocument()
  })

  it('names a new best once, not twice for equal sets', async () => {
    const { user } = await start()
    await user.click(tick(1))
    expect(screen.queryByText('New best')).not.toBeInTheDocument()
    for (const n of [2, 3]) {
      await user.clear(input(`${SQUAT} set ${n} weight`))
      await user.type(input(`${SQUAT} set ${n} weight`), '65')
    }
    await user.click(tick(3))
    await user.click(tick(2))
    expect(screen.getAllByText('New best')).toHaveLength(1)
  })

  it('takes a decimal comma and refuses what is out of range', async () => {
    const { user } = await start()
    const weight = input(`${SQUAT} set 1 weight`)
    await user.clear(weight)
    await user.type(weight, '62,25')
    expect(open().sets[0].weight).toBe(62.25)
    await user.clear(weight)
    await user.type(weight, '1001')
    expect(weight).toHaveAttribute('aria-invalid', 'true')
    await user.click(tick(1))
    expect(tick(1)).not.toBeChecked()
    await user.clear(weight)
    expect(open().sets[0].weight).toBe(0)
    expect(weight).toHaveAttribute('placeholder', 'Bodyweight')
    const reps = input(`${SQUAT} set 1 reps`)
    await user.clear(reps)
    await user.type(reps, '2.5')
    expect(reps).toHaveAttribute('aria-invalid', 'true')
  })

  it('adds and removes sets', async () => {
    const { user } = await start()
    await user.click(button(`Add set to ${SQUAT}`))
    expect(input(`${SQUAT} set 4 weight`).value).toBe('62.5')
    await user.click(button(`Remove set from ${SQUAT}`))
    expect(screen.queryByLabelText(`${SQUAT} set 4 weight`)).not.toBeInTheDocument()
  })

  it('finishes, asking only about unticked sets and dropping them', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const { user } = await start()
    const id = open().id
    await user.click(tick(1))
    await user.click(button('Finish'))
    expect(open()).toBeDefined()
    await user.click(button('Finish'))
    expect(ask).toHaveBeenCalledTimes(2)
    const done = store.data.workouts.find(w => w.id === id)!
    expect(done.endedAt).not.toBeNull()
    expect(done.sets).toHaveLength(1)
    expect(await screen.findByRole('button', { name: 'Start Full body' })).toBeInTheDocument()
  })

  it('stays open with the sets when finishing cannot be saved', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user } = await start()
    await user.click(tick(1))
    offline = true
    await user.click(button('Finish'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not finish')
    expect(input(`${SQUAT} set 3 weight`)).toBeInTheDocument()
    expect(tick(1)).toBeChecked()
  })

  it('asks before discarding', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    const { user } = await start()
    await user.click(button('Discard workout'))
    expect(open()).toBeDefined()
    await user.click(button('Discard workout'))
    expect(ask).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('button', { name: 'Start Full body' })).toBeInTheDocument()
    expect(store.data.workouts).toHaveLength(2)
  })

  it('keeps the rest timer right after the tab was in the background', async () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    await start()
    fireEvent.click(button('120 s'))
    fireEvent.click(tick(1))
    expect(screen.getByRole('timer')).toHaveTextContent('2:00')
    vi.setSystemTime(Date.now() + 70_000) // no intervals ran meanwhile
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.getByRole('timer')).toHaveTextContent('0:50')
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(screen.getByRole('status', { name: 'Rest' })).toHaveTextContent('Rest over')
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('gym-rest')).toBe('120')
    fireEvent.click(button('Skip rest'))
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  it('adds your own exercise with a unique name and finds it again', async () => {
    const { user } = show()
    await user.click(button('Start empty'))
    await user.click(await screen.findByRole('button', { name: 'Add exercise' }))
    const search = await screen.findByRole('searchbox', { name: 'Search by name or muscle' })
    await user.type(search, 'barbell squat')
    await user.click(button('Add your own exercise'))
    await user.clear(input('Name'))
    await user.type(input('Name'), 'barbell squat')
    await user.click(button('Save exercise'))
    expect(screen.getByText('You already have an exercise with this name')).toBeInTheDocument()
    await user.clear(input('Name'))
    await user.type(input('Name'), 'Sled drag')
    await user.click(button('Save exercise'))
    expect(await screen.findByRole('region', { name: 'Sled drag' })).toBeInTheDocument()
    expect(store.data.profile.customExercises.map(e => e.name)).toEqual(['Sled drag'])
    await user.click(button('Add exercise'))
    await user.type(await screen.findByRole('searchbox'), 'sled dr')
    expect(screen.getByRole('button', { name: /^Sled drag/ })).toBeInTheDocument()
  })

  it('finds exercises by muscle, recently used first', async () => {
    const { user } = show()
    await user.click(button('Start empty'))
    await user.click(await screen.findByRole('button', { name: 'Add exercise' }))
    const list = await screen.findByRole('list', { name: 'Exercises' })
    expect(within(list).getAllByRole('button')[0]).toHaveTextContent(/Barbell (Squat|Bench)/)
    await user.type(screen.getByRole('searchbox'), 'chest')
    expect(within(list).getAllByRole('button')[0]).toHaveTextContent('Barbell Bench Press')
  })
})

describe('gym page', () => {
  it('shows this week and compares each recent best with the time before', async () => {
    show()
    expect(screen.getByText('Trained 1 day this week')).toBeInTheDocument()
    const recent = panel('Recent workouts')
    expect(await recent.findByText('up from 60 kg x 8')).toBeInTheDocument()
    expect(recent.getByText('62.5 kg x 8')).toBeInTheDocument()
    expect(recent.getAllByText('first time')).toHaveLength(2)
  })

  it('switches the unit label only, and says so', async () => {
    const { user } = show()
    await screen.findByText('62.5 kg x 8')
    expect(screen.getByText(/Changes the label only/)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'lb' }))
    expect(screen.getByText('62.5 lb x 8')).toBeInTheDocument()
    expect(store.data.workouts[1].sets[0].weight).toBe(62.5)
  })

  it('edits and deletes a finished workout', async () => {
    const { user } = show()
    await user.click(button(/^Edit Full body, Monday|^Edit Full body, 28 Dec/))
    const weight = await screen.findByLabelText(`${SQUAT} set 1 weight`)
    await user.clear(weight)
    await user.type(weight, '70')
    expect(store.data.workouts.find(w => w.id === 'workout-2')!.sets[0].weight).toBe(70)
    await user.click(button('Done'))
    expect(await screen.findByText('70 kg x 8')).toBeInTheDocument()
    await user.click(button(/^Edit Full body, (Monday|28 Dec)/))
    await user.click(await screen.findByRole('button', { name: 'Delete workout' }))
    expect(store.data.workouts.map(w => w.id)).toEqual(['workout-1'])
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(store.data.workouts).toHaveLength(2)
  })

  it('keeps an exercise it no longer knows', async () => {
    const data = sampleData(TODAY)
    data.routines[0].exercises[0].exerciseId = 'Gone_Exercise'
    const { user } = show(data)
    await user.click(button('Start Full body'))
    expect(await screen.findByRole('region', { name: 'Unknown exercise' })).toBeInTheDocument()
    expect(open().sets[0].exerciseId).toBe('Gone_Exercise')
  })

  it('makes a routine', async () => {
    const { user } = show()
    await user.click(button('New routine'))
    await user.click(button('Save routine'))
    expect(screen.getByText('Add a name')).toBeInTheDocument()
    await user.type(input('Name'), 'Push day')
    await user.click(button('Add exercise'))
    await user.type(await screen.findByRole('searchbox'), 'barbell squat')
    await user.click(within(screen.getByRole('list', { name: 'Exercises' })).getByRole('button', { name: /^Barbell Squat(?! )/ }))
    await user.click(button(`More sets of ${SQUAT}`))
    await user.click(button('Save routine'))
    expect(store.data.routines[1]).toMatchObject({ name: 'Push day', exercises: [{ exerciseId: 'Barbell_Squat', sets: 4 }] })
  })

  it('draws an exercise history with a text summary and every value', async () => {
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${SQUAT}`) }))
    expect(screen.getByRole('img', { name: /From 60 kg x 8 .* to 62\.5 kg x 8/ })).toBeInTheDocument()
    expect(panel('Every session').getAllByRole('listitem')).toHaveLength(2)
  })
})
