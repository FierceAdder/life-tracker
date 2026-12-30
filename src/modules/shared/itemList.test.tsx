import { act, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { StoreProvider } from '../../data/StoreContext'
import { DEFAULT_PROFILE, newItem, type Data, type Item, type Store } from '../../data/types'
import { ToastProvider } from '../../ui'
import ContestsPage from '../contests/Page'
import EventsPage from '../events/Page'
import GoalsPage from '../goals/Page'
import QuestsPage from '../quests/Page'

const google = vi.hoisted(() => ({ items: [] as unknown[] }))
vi.mock('../../features/google/useGoogleItems', () => ({ useGoogleItems: () => google.items }))

const TODAY = '2026-12-30' // a Wednesday

beforeEach(() => {
  google.items = []
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`))
})
afterEach(() => vi.useRealTimers())

let store: Store
let hold: (() => void)[] | null = null

function App({ items, Page }: { items: Item[]; Page: ComponentType }) {
  const data: Data = { profile: structuredClone(DEFAULT_PROFILE), items, areas: [], logs: [], routines: [], workouts: [], plans: [] }
  const memory = useMemoryStore(data)
  // With `hold` set, saves wait, as they would on a slow connection.
  store = hold ? { ...memory, save: (c, row) => new Promise<void>(done => hold!.push(() => void memory.save(c, row).then(done))) } : memory
  return (
    <StoreProvider store={store}>
      <ToastProvider>
        <MemoryRouter><Page /></MemoryRouter>
      </ToastProvider>
    </StoreProvider>
  )
}

function show(Page: ComponentType, items: Item[] = []) {
  render(<App Page={Page} items={items} />)
  return userEvent.setup()
}

const event = (title: string, patch: Partial<Item> = {}) => newItem({ module: 'events', kind: 'event', title, ...patch })
const task = (title: string, patch: Partial<Item> = {}) => newItem({ module: 'events', kind: 'task', title, ...patch })
const contest = (title: string, patch: Partial<Item> = {}) => newItem({ module: 'contests', kind: 'contest', title, ...patch })
const goal = (title: string, have: number, target: number, patch: Partial<Item> = {}) =>
  newItem({ module: 'goals', kind: 'goal', title, progress: { have, target, unit: 'problems' }, ...patch })
const quest = (title: string, patch: Partial<Item> = {}) => newItem({ module: 'quests', kind: 'quest', title, ...patch })

const titles = (el: HTMLElement) => [...el.querySelectorAll('.row-title')].map(t => t.textContent)
const group = (name: string) => screen.getByRole('region', { name })
const fold = (name: RegExp) => screen.getByText(name, { selector: 'summary' }).closest('details')!

describe('events page', () => {
  it('groups by when, soonest first, with Past folded and most recent first', () => {
    google.items = [event('From Google', { date: '2027-01-02', source: 'google' })]
    show(EventsPage, [
      event('Far off', { date: '2027-02-20' }),
      event('Tonight', { date: TODAY, time: 1140 }),
      event('Running fest', { date: '2026-12-29', endDate: '2026-12-31' }),
      event('Old', { date: '2026-12-01' }),
      event('Recent', { date: '2026-12-28' }),
      event('This morning', { date: TODAY, time: 540 }),
      task('Someday'),
      task('Late form', { date: '2026-12-29' }),
    ])
    expect(titles(group('Today'))).toEqual(['Late form', 'Running fest', 'Tonight'])
    expect(titles(group('This week'))).toEqual(['From Google'])
    expect(titles(group('Later'))).toEqual(['Far off'])
    expect(titles(group('No date'))).toEqual(['Someday'])
    expect(titles(fold(/^Past/))).toEqual(['This morning', 'Recent', 'Old'])
    expect(fold(/^Past/)).not.toHaveAttribute('open')
    expect(within(group('This week')).getByText('in 3 days')).toBeInTheDocument()
    expect(within(group('Today')).getByText(/Overdue/)).toBeInTheDocument()
  })

  it('shows a weekly event once, on its next date', () => {
    show(EventsPage, [event('Club meet', { date: '2026-12-04', time: 1000, repeat: { days: [5], until: null } })])
    expect(titles(group('This week'))).toEqual(['Club meet'])
    expect(screen.getByText('in 2 days')).toBeInTheDocument()
  })

  it('ticks dated and undated tasks, with Undo', async () => {
    const user = show(EventsPage, [task('Someday'), task('Buy ticket', { date: '2027-01-01' })])
    await user.click(screen.getByRole('checkbox', { name: 'Someday' }))
    await user.click(screen.getByRole('checkbox', { name: 'Buy ticket' }))
    expect(store.data.items.every(i => i.done)).toBe(true)
    await waitFor(() => expect(titles(fold(/^Past/))).toEqual(['Buy ticket', 'Someday']))
    await user.click(screen.getAllByRole('button', { name: 'Undo' })[0])
    expect(titles(group('No date'))).toEqual(['Someday'])
  })

  it('opens an event in the editor, read-only for Google', async () => {
    google.items = [event('From Google', { date: '2027-01-02', source: 'google' })]
    const user = show(EventsPage)
    await user.click(screen.getByRole('button', { name: /From Google/ }))
    expect(screen.getByText(/comes from Google Calendar/)).toBeInTheDocument()
  })
})

describe('contests page', () => {
  it('shows time, countdown, length and a link in a new tab', () => {
    show(ContestsPage, [contest('Round 5', { date: '2027-01-02', time: 1200, endTime: 1290, url: 'https://example.com/r5' })])
    const later = within(group('This week'))
    expect(later.getByText('in 3 days')).toBeInTheDocument()
    expect(later.getByText('20:00')).toBeInTheDocument()
    expect(later.getByText('1 h 30 min long')).toBeInTheDocument()
    const link = later.getByRole('link', { name: 'Open link for Round 5' })
    expect(link).toHaveAttribute('href', 'https://example.com/r5')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('drops a link that is not a web link', () => {
    show(ContestsPage, [contest('Bad', { date: TODAY, url: 'javascript:alert(1)' })])
    expect(screen.queryByRole('link', { name: /Open link/ })).not.toBeInTheDocument()
  })

  it('mentions connecting a calendar only without a Google contest', () => {
    show(ContestsPage)
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  it('says nothing about connecting once a Google contest is there', () => {
    google.items = [contest('From Google', { date: TODAY, source: 'google' })]
    show(ContestsPage)
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
  })
})

describe('goals page', () => {
  it('shows progress as text and a bar, and adds 1 with Undo', async () => {
    const user = show(GoalsPage, [goal('Practice', 12, 50)])
    expect(screen.getByRole('progressbar', { name: 'Practice' })).toHaveAttribute('aria-valuetext', '12 of 50 problems')
    await user.click(screen.getByRole('button', { name: 'Add 1 to Practice' }))
    expect(store.data.items[0].progress!.have).toBe(13)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(store.data.items[0].progress!.have).toBe(12)
  })

  it('counts every quick press, even while saves are still waiting', async () => {
    hold = []
    try {
      const user = show(GoalsPage, [goal('Practice', 12, 50)])
      const plus = screen.getByRole('button', { name: 'Add 1 to Practice' })
      await user.click(plus)
      await user.click(plus)
      await user.click(plus)
      await act(async () => hold!.forEach(run => run()))
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '15')
    } finally {
      hold = null
    }
  })

  it('undoes +1 without undoing a later Mark done', async () => {
    const user = show(GoalsPage, [goal('Practice', 49, 50)])
    await user.click(screen.getByRole('button', { name: 'Add 1 to Practice' }))
    const undo = screen.getByRole('button', { name: 'Undo' })
    await user.click(screen.getByRole('button', { name: 'Mark Practice done' }))
    await user.click(undo)
    expect(store.data.items[0]).toMatchObject({ done: true, progress: { have: 49 } })
  })

  it('offers Mark done at the target, never doing it alone, and folds completed goals', async () => {
    const user = show(GoalsPage, [goal('Practice', 49, 50)])
    expect(screen.queryByRole('button', { name: /Mark .* done/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add 1 to Practice' }))
    expect(store.data.items[0].done).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Mark Practice done' }))
    expect(store.data.items[0].done).toBe(true)
    await waitFor(() => expect(titles(fold(/^Completed/))).toEqual(['Practice']))
  })
})

describe('side quests page', () => {
  it('never calls anything overdue or shows dates, and folds done ones', async () => {
    const user = show(QuestsPage, [quest('Pottery', { date: '2026-01-01' }), quest('Read a map', { done: true })])
    expect(screen.queryByText(/overdue|due|Jan/i)).not.toBeInTheDocument()
    expect(titles(fold(/^Done/))).toEqual(['Read a map'])
    await user.click(screen.getByRole('checkbox', { name: 'Pottery' }))
    expect(screen.getByRole('checkbox', { name: 'Pottery' })).toBeChecked()
    await waitFor(() => expect(titles(fold(/^Done/))).toEqual(['Pottery', 'Read a map']))
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(store.data.items[0].done).toBe(false)
  })
})

describe('empty pages', () => {
  it.each([
    [EventsPage, /Plans, functions/, 'Add event'],
    [ContestsPage, /Coding rounds/, 'Add contest'],
    [GoalsPage, /something you are counting/i, 'Add goal'],
    [QuestsPage, /just for fun/, 'Add side quest'],
  ])('say what belongs there and offer Add (%#)', async (Page, text, add) => {
    const user = show(Page)
    expect(screen.getByText(text)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: add }))
    expect(screen.getByRole('dialog', { name: add })).toBeInTheDocument()
  })
})

describe('rows that leave, and pages left open', () => {
  it('keeps keyboard focus in the list when a ticked or finished row moves away', async () => {
    const user = show(EventsPage, [task('Buy charger')])
    await user.click(screen.getByRole('checkbox', { name: 'Buy charger' }))
    expect(document.activeElement).toHaveClass('life-box')
  })

  it('keeps focus in the list after Mark done', async () => {
    const user = show(GoalsPage, [goal('Practice', 5, 5)])
    await user.click(screen.getByRole('button', { name: 'Mark Practice done' }))
    expect(document.activeElement).toHaveClass('life-box')
  })

  it('undoes only the tick, keeping changes made since', async () => {
    const user = show(EventsPage, [task('Buy charger')])
    await user.click(screen.getByRole('checkbox', { name: 'Buy charger' }))
    await act(() => store.save('items', { ...store.data.items[0], note: 'USB-C' }))
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(store.data.items[0]).toMatchObject({ done: false, note: 'USB-C' })
  })

  it.each([
    ['events', EventsPage, event('Fest', { date: '2026-12-31' }), /Tomorrow/, /Today|On now/],
    ['contests', ContestsPage, contest('Round', { date: '2026-12-31' }), /^Tomorrow$/, /^Today$/],
    ['goals', GoalsPage, goal('Practice', 1, 5, { date: '2026-12-31' }), /Due tomorrow/, /Due today/],
  ])('moves the %s page to the new day at midnight', (_, Page, item, before, after) => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${TODAY}T23:59:00`))
    show(Page as ComponentType, [item as Item])
    expect(screen.getAllByText(before as RegExp).length).toBeGreaterThan(0)
    act(() => { vi.advanceTimersByTime(120_000) })
    expect(screen.getAllByText(after as RegExp).length).toBeGreaterThan(0)
  })
})
