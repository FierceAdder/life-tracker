import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { useMemoryStore } from '../../data/memoryStore'
import { StoreProvider, useStore } from '../../data/StoreContext'
import { DEFAULT_PROFILE, newItem, type Data, type Profile } from '../../data/types'
import { useVisibleItems } from '../../data/selectors'
import { ToastProvider } from '../../ui'
import GooglePanel from './GooglePanel'
import { clearGoogleCache, useGoogleItems } from './useGoogleItems'

const fake = vi.hoisted(() => ({
  on: true,
  session: null as { access_token: string; user: { id: string } } | null,
  invoke: vi.fn(),
  signedOut: () => {},
}))
vi.mock('../../data/supabaseClient', () => ({
  get supabase() {
    return fake.on ? {
      auth: {
        getSession: async () => ({ data: { session: fake.session }, error: null }),
        onAuthStateChange: (cb: (event: string) => void) => { fake.signedOut = () => cb('SIGNED_OUT') },
      },
      functions: { invoke: fake.invoke },
    } : null
  },
}))

const startUrl = 'http://fn.test/functions/v1/google-calendar/start'
const shown = (module: 'contests' | 'events' = 'contests') => [{ id: 'c1', name: 'Codeforces rounds', module, shown: true }]
const event = { ...newItem({ module: 'events', kind: 'event', title: 'Round 1000', date: '2027-01-05', source: 'google' }), id: 'g:c1:e1' }
const list = { calendars: [{ id: 'c1', name: 'Codeforces rounds' }, { id: 'me@x', name: 'Personal' }], startUrl }
const fail = (error: string) => ({ data: null, error: { context: Response.json({ error, startUrl }, { status: 409 }) } })

function server(answers: Record<string, unknown>) {
  fake.invoke.mockImplementation(async (name: string) => {
    const answer = answers[name.split('/')[1]]
    if (!answer) return { data: null, error: new Error('offline') }
    return 'error' in (answer as object) ? answer : { data: answer, error: null }
  })
}
const events = (items = [event]) => ({ items, failed: [] as string[], cut: [] as string[] })
const calls = (route: string) => fake.invoke.mock.calls.filter(c => c[0] === `google-calendar/${route}`)

function wrapper(profile: Partial<Profile> = {}, path = '/settings') {
  const initial: Data = { profile: { ...structuredClone(DEFAULT_PROFILE), ...profile }, items: [], areas: [], logs: [], routines: [], workouts: [], plans: [] }
  return function Wrapper({ children }: { children: ReactNode }) {
    const store = useMemoryStore(initial)
    return <StoreProvider store={store}><ToastProvider><MemoryRouter initialEntries={[path]}>{children}</MemoryRouter></ToastProvider></StoreProvider>
  }
}

beforeEach(() => {
  act(() => clearGoogleCache())
  localStorage.clear()
  fake.on = true
  fake.session = { access_token: 'jwt', user: { id: 'u1' } }
  fake.invoke.mockReset()
})
afterEach(() => vi.useRealTimers())

test('without a server there are no items and nothing is asked', async () => {
  fake.on = false
  const { result } = renderHook(() => useGoogleItems(), { wrapper: wrapper({ googleCalendars: shown() }) })
  await act(async () => {})
  expect(result.current).toEqual([])
  expect(fake.invoke).not.toHaveBeenCalled()
})

test('callers share one fetch, and items take the chosen module', async () => {
  server({ events: events() })
  const { result } = renderHook(() => [useGoogleItems(), useGoogleItems(), useVisibleItems()], { wrapper: wrapper({ googleCalendars: shown() }) })
  await waitFor(() => expect(result.current[0]).toHaveLength(1))
  expect(result.current[1]).toEqual(result.current[0])
  expect(result.current[0][0]).toMatchObject({ module: 'contests', kind: 'contest', source: 'google' })
  expect(result.current[2]).toHaveLength(1)
  expect(calls('events')).toHaveLength(1)
  expect(calls('events')[0][1]).toEqual({ body: { calendars: ['c1'], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } })
})

test('returning to the tab refreshes only after 10 minutes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  server({ events: events() })
  const { result } = renderHook(() => useGoogleItems(), { wrapper: wrapper({ googleCalendars: shown() }) })
  await waitFor(() => expect(result.current).toHaveLength(1))
  const back = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
  await back()
  expect(calls('events')).toHaveLength(1)
  vi.setSystemTime(Date.now() + 10 * 60_000 + 1)
  await back()
  await waitFor(() => expect(calls('events')).toHaveLength(2))
})

test('the last result shows offline, only to the same person, and goes at sign-out', async () => {
  server({ events: events() })
  const view = () => renderHook(() => useGoogleItems(), { wrapper: wrapper({ googleCalendars: shown() }) })
  const first = view()
  await waitFor(() => expect(first.result.current).toHaveLength(1))
  first.unmount()
  const saved = localStorage.getItem('life-tracker:google')!
  const reopen = async (user: string) => {
    act(() => clearGoogleCache())
    localStorage.setItem('life-tracker:google', saved)
    fake.session!.user.id = user
    server({})
    const next = view()
    await act(async () => {})
    return next
  }
  expect((await reopen('u1')).result.current).toHaveLength(1)
  const other = await reopen('u2')
  expect(other.result.current).toEqual([])
  expect(localStorage.getItem('life-tracker:google') ?? '').not.toContain('Round 1000')

  const mine = await reopen('u1')
  act(() => fake.signedOut())
  expect(mine.result.current).toEqual([])
  expect(localStorage.getItem('life-tracker:google')).toBeNull()
})

test('an expired connection says so and the rest of the app still works', async () => {
  server({ calendars: fail('reconnect'), events: fail('reconnect') })
  function App() {
    const items = useVisibleItems()
    return <><GooglePanel /><p>{items.length} items and {useStore().data.profile.googleCalendars.length} calendar kept</p></>
  }
  render(<App />, { wrapper: wrapper({ googleCalendars: shown() }) })
  expect(await screen.findByText('Google Calendar disconnected. Connect again.')).toBeInTheDocument()
  expect(screen.getByText('0 items and 1 calendar kept')).toBeInTheDocument()

  const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {})
  await userEvent.click(screen.getByRole('button', { name: 'Connect again' }))
  await waitFor(() => expect(submit).toHaveBeenCalled())
  const form = submit.mock.contexts[0] as HTMLFormElement
  expect([form.method, form.action, new FormData(form).get('access_token')]).toEqual(['post', startUrl, 'jwt'])
  form.remove()
  submit.mockRestore()
})

test('after connecting, calendars are listed switched off with a suggested module', async () => {
  server({ calendars: list, events: events() })
  render(<GooglePanel />, { wrapper: wrapper({}, '/settings?google=connected') })
  const contests = await screen.findByRole('checkbox', { name: 'Codeforces rounds' })
  expect(contests).not.toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Personal' })).not.toBeChecked()
  expect(screen.getByRole('combobox', { name: 'Module for Codeforces rounds' })).toHaveValue('contests')
  expect(screen.getByRole('combobox', { name: 'Module for Personal' })).toHaveValue('events')
  expect(screen.getByText('Google Calendar connected. Switch on the calendars you want to see.')).toBeInTheDocument()
  expect(calls('events')).toHaveLength(0)

  await userEvent.click(contests)
  await waitFor(() => expect(calls('events')).toHaveLength(1))
  expect(contests).toBeChecked()
})

test('a calendar that fails or is cut is named', async () => {
  server({ calendars: list, events: { items: [], failed: ['c1'], cut: ['me@x'] } })
  render(<GooglePanel />, { wrapper: wrapper({ googleCalendars: [...shown(), { id: 'me@x', name: 'Personal', module: 'events', shown: true }] }) })
  expect(await screen.findByText('Could not load Codeforces rounds. Try Refresh.')).toBeInTheDocument()
  expect(screen.getByText('Personal has more than 2,500 events, so only the first 2,500 are shown.')).toBeInTheDocument()
})

test('disconnect forgets the events and the calendar choices', async () => {
  server({ calendars: list, events: events(), disconnect: { revoked: true } })
  function Count() { return <p>{useVisibleItems().length} items</p> }
  render(<><GooglePanel /><Count /></>, { wrapper: wrapper({ googleCalendars: shown() }) })
  await screen.findByText('1 items')
  server({ calendars: fail('not_connected'), disconnect: { revoked: true } })
  await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
  expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument()
  expect(screen.getByText('0 items')).toBeInTheDocument()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(localStorage.getItem('life-tracker:google') ?? '').not.toContain('Round 1000')
})

test('adds a calendar by link once Google can read it, keeps it on refresh, and removes it', async () => {
  const added = 'abc@group.calendar.google.com'
  server({ calendars: list, events: { ...events([]), names: { [added]: 'LeetCode contests' } } })
  const user = userEvent.setup()
  render(<GooglePanel />, { wrapper: wrapper() })
  const box = await screen.findByLabelText('Add a calendar by link')
  await user.type(box, 'nonsense'); await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(screen.getByText('Paste a Google Calendar link or calendar ID.')).toBeInTheDocument()
  await user.clear(box); await user.type(box, added); await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(await screen.findByRole('checkbox', { name: 'LeetCode contests' })).toBeChecked()
  expect(screen.getByLabelText('Module for LeetCode contests')).toHaveValue('contests')
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: 'Remove LeetCode contests' }))
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'LeetCode contests' })).not.toBeInTheDocument())
})

test('does not add a calendar Google cannot open', async () => {
  server({ calendars: list, events: { ...events([]), failed: ['x@y.com'] } })
  const user = userEvent.setup()
  render(<GooglePanel />, { wrapper: wrapper() })
  await user.type(await screen.findByLabelText('Add a calendar by link'), 'x@y.com')
  await user.click(screen.getByRole('button', { name: 'Add' }))
  expect(await screen.findByText(/could not open that calendar/)).toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: 'x@y.com' })).not.toBeInTheDocument()
})
