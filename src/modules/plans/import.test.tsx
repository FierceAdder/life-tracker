import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Store } from '../../data/types'
import type { PlanDraft } from '../../lib/plans'
import { ToastProvider } from '../../ui'
import ImportPlan from './ImportPlan'

const TODAY = '2026-12-30' // a Wednesday
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const task = { note: '', part: 'Week 1', fromDay: null, toDay: null, weekdays: [] as number[] }
const draft: PlanDraft = {
  title: 'Exam prep', goal: { text: 'Solve problems', target: 100, unit: 'problems', byDay: 28 }, start: null, startsMonday: true,
  tasks: [
    { ...task, text: 'Read chapter 1', fromDay: 1 },
    { ...task, text: 'Exercises', fromDay: 1, toDay: 7 },
    { ...task, text: 'Revise', part: 'Always', weekdays: [1, 3, 5], toDay: 28 },
    { ...task, text: 'Buy a notebook', part: 'Always' },
  ],
}

let store: Store
let fail = 0 // how many plan saves to refuse
function App() {
  const memory = useMemoryStore(sampleData(TODAY))
  store = memory
  const flaky: Store = { ...memory, save: (c, row) => (c === 'plans' && fail-- > 0 ? Promise.reject(new Error('offline')) : memory.save(c, row)) }
  return <StoreProvider store={flaky}><ToastProvider><MemoryRouter><ImportPlan /></MemoryRouter></ToastProvider></StoreProvider>
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const goals = () => store.data.items.filter(i => i.title === 'Solve problems')
async function read(answer: unknown = draft) {
  const asked = vi.fn(async (..._: unknown[]) => ({ json: async () => answer }))
  vi.stubGlobal('fetch', asked)
  fail = 0
  render(<App />)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'my plan' } })
  press('Read it')
  return asked
}
const review = async (answer?: PlanDraft) => { const asked = await read(answer); await screen.findByRole('heading', { name: 'Check your plan' }); return asked }

it('saves a checked plan with its goal', async () => {
  const before = sampleData(TODAY).plans.length
  const asked = await review()
  expect(asked.mock.calls[0][0]).toBe('/api/plan')
  expect(store.data.plans).toHaveLength(before)
  expect(screen.getByText('4 Jan to 10 Jan')).toBeInTheDocument()
  expect(screen.getByText('Mon, Wed, Fri until 31 Jan')).toBeInTheDocument()
  press('Save')
  await waitFor(() => expect(store.data.plans).toHaveLength(before + 1))
  const plan = store.data.plans.at(-1)!
  expect(plan).toMatchObject({ title: 'Exam prep', goal: 'Solve problems', start: '2027-01-04', ended: false })
  expect(plan.tasks.map(t => [t.from, t.to, t.weekdays])).toEqual([
    ['2027-01-04', '2027-01-04', []], ['2027-01-04', '2027-01-10', []], ['2027-01-04', '2027-01-31', [1, 3, 5]], [null, null, []],
  ])
  expect(goals()).toMatchObject([{ id: plan.goalId, module: 'goals', kind: 'goal', date: '2027-01-31', progress: { have: 0, target: 100, unit: 'problems' } }])
})

it('moves dates with the start date, and leaves the goal out when unticked', async () => {
  await review()
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-01-05' } })
  expect(screen.getByText(/weekdays will not line up/)).toBeInTheDocument()
  expect(screen.getByText('Tue 5 Jan')).toBeInTheDocument()
  expect(screen.getByText('Last day: Mon 1 Feb')).toBeInTheDocument()
  fireEvent.click(screen.getByLabelText('Also add it to Goals'))
  press('Save')
  await waitFor(() => expect(store.data.plans.at(-1)).toMatchObject({ start: '2027-01-05', goalId: null }))
  expect(goals()).toHaveLength(0)
})

it('makes one goal and one plan when a failed save is tried again', async () => {
  await review()
  const before = store.data.plans.length
  fail = 1
  press('Save')
  expect(await screen.findByRole('alert')).toHaveTextContent('press Save again')
  press('Save')
  await waitFor(() => expect(store.data.plans).toHaveLength(before + 1))
  expect(goals()).toHaveLength(1)
  expect(store.data.plans.at(-1)!.goalId).toBe(goals()[0].id)
})

it('says why a document could not be read', async () => {
  await read({ error: 'not_plan' })
  expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't find a plan")
})

it('says why Save is blocked', async () => {
  await review({ ...draft, tasks: [draft.tasks[1]] })
  const blocked = (text: string) => { expect(screen.getAllByRole('status')[0]).toHaveTextContent(text); expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled() }
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  set('Name', ''); blocked('Give the plan a name.'); set('Name', 'x')
  set('Start date', ''); blocked('Pick a start date.'); set('Start date', '2027-01-04')
  set('Task', ''); blocked('A task has no text.'); set('Task', 'Exercises')
  press('Edit Exercises')
  set('To', '2027-01-01'); blocked('ends before it starts')
  set('To', ''); blocked('needs a full date')
  set('When', 'repeat'); blocked('Pick the weekdays')
  set('When', 'any')
  fireEvent.click(screen.getByLabelText('Include Exercises')); blocked('No task is left')
  press('Add a task to Week 1'); blocked('A task has no text.')
})
