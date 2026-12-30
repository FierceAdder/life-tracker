import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { sampleData } from '../data/sample'
import { DEFAULT_PROFILE, type Data, type Store } from '../data/types'
import App from './App'

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string; user_metadata: { full_name?: string } } },
  listener: (_: string, __: unknown) => {},
  status: 'ready' as Store['status'],
  saveFails: false,
  data: {} as Record<string, Data>,
  invoke: vi.fn(),
  oauth: vi.fn(async () => ({ error: null })),
}))

vi.mock('../data/supabaseClient', () => ({
  storedUser: () => null,
  supabase: {
    auth: {
      onAuthStateChange(listener: typeof h.listener) {
        h.listener = listener
        listener('INITIAL_SESSION', h.session)
        return { data: { subscription: { unsubscribe() {} } } }
      },
      // Only Google Calendar asks here; an error makes it leave things alone.
      async getSession() { return { data: { session: null }, error: new Error('no server') } },
      async signOut() { h.listener('SIGNED_OUT', null); return { error: null } },
      signInWithOAuth: h.oauth,
    },
    functions: { invoke: h.invoke },
  },
}))

vi.mock('../data/supabaseStore', async () => {
  const { useMemoryStore } = await import('../data/memoryStore')
  return {
    hasCachedData: () => false,
    useSupabaseStore(userId: string): Store {
      const store = useMemoryStore(h.data[userId])
      return {
        ...store,
        status: h.status,
        // Like the synced store: the change shows at once and drops off again if it cannot be saved.
        async saveProfile(patch) {
          if (!h.saveFails) return store.saveProfile(patch)
          const before = store.data.profile
          await store.saveProfile(patch)
          await store.saveProfile(before)
          throw new Error('offline')
        },
      }
    },
  }
})

const empty = (): Data => ({
  profile: structuredClone(DEFAULT_PROFILE), items: [], areas: [], logs: [], routines: [], workouts: [], plans: [],
})

function signIn(id: string, data: Data, fullName?: string) {
  h.data[id] = data
  h.session = { user: { id, email: `${id}@example.com`, user_metadata: { full_name: fullName } } }
}

const open = (path = '/') => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
const main = () => within(screen.getByRole('main'))
const rail = () => within(screen.getByRole('navigation', { name: 'Main' }))

beforeEach(() => {
  h.session = null
  h.status = 'ready'
  h.saveFails = false
  h.data = {}
  h.invoke.mockReset()
  window.history.replaceState(null, '', '/')
})

it('signed out shows only sign-in', async () => {
  open('/settings')
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Try the demo' })).toHaveAttribute('href', '/demo')
  await userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }))
  expect(h.oauth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${location.origin}/` } })
})

it.each([
  ['/?error=access_denied&error_description=SECRET', 'Google sign-in was cancelled.'],
  ['/#error=server_error&error_code=unexpected_failure&error_description=SECRET', 'Google sign-in did not work. Please try again.'],
])('reads a failed sign-in from %s, then cleans the address', (address, message) => {
  window.history.replaceState(null, '', address)
  open()
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument()
  expect(location.search + location.hash).toBe('')
})

it('takes a new person through name and modules to an empty dashboard', async () => {
  const user = userEvent.setup()
  signIn('new', empty(), 'Asha Rao')
  open()
  const name = screen.getByRole('textbox', { name: 'Your name' })
  expect(name).toHaveValue('Asha Rao')
  await user.clear(name)
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByText('Add a name')).toBeInTheDocument()
  await user.type(name, 'Asha')
  await user.click(screen.getByRole('button', { name: 'Next' }))

  const switches = screen.getAllByRole('switch')
  expect(switches).toHaveLength(8)
  for (const s of switches) expect(s).toBeChecked()
  for (const s of switches) await user.click(s)
  expect(switches.filter(s => (s as HTMLInputElement).checked)).toHaveLength(1) // the last one stays on
  await user.click(screen.getByRole('switch', { name: 'College' }))
  await user.click(screen.getByRole('button', { name: 'Finish' }))

  expect(await screen.findByText('Add your timetable?')).toBeInTheDocument()
  expect(main().getByText('Needs attention')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Not now' }))
  expect(screen.queryByText('Add your timetable?')).not.toBeInTheDocument()
})

it('keeps what was typed when the first run cannot be saved', async () => {
  const user = userEvent.setup()
  signIn('new', empty())
  h.saveFails = true
  open()
  await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Asha')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await user.click(screen.getByRole('switch', { name: 'Gym' }))
  await user.click(screen.getByRole('button', { name: 'Finish' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not save')
  expect(screen.getByRole('switch', { name: 'Gym' })).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Asha')
})

it('never shows the first run or a dashboard before the data has loaded', async () => {
  signIn('a', empty())
  h.status = 'loading'
  const view = open()
  expect(screen.getByRole('status')).toHaveTextContent('Loading')
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByText('Needs attention')).not.toBeInTheDocument()
  view.unmount()

  h.status = 'offline'
  open()
  expect(screen.getByRole('alert')).toHaveTextContent('Check your connection')
  const retry = vi.fn()
  window.addEventListener('focus', retry)
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalled()
  window.removeEventListener('focus', retry)
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
})

it('says so when showing saved data offline', () => {
  signIn('a', sampleData('2026-12-30'))
  h.status = 'offline'
  open()
  expect(screen.getByText("Offline. Showing your last saved data; changes can't be saved.")).toBeInTheDocument()
  expect(main().getByText('Needs attention')).toBeInTheDocument()
})

it('switching a module off hides it and switching it on brings the data back', async () => {
  const user = userEvent.setup()
  signIn('a', sampleData('2026-12-30'))
  open('/settings')
  expect(rail().getByRole('link', { name: 'Gym' })).toBeInTheDocument()
  await user.click(screen.getByRole('switch', { name: 'Gym' }))
  expect(rail().queryByRole('link', { name: 'Gym' })).not.toBeInTheDocument()
  await user.click(rail().getByRole('link', { name: 'Dashboard' }))
  expect(main().queryByRole('heading', { name: 'Gym' })).not.toBeInTheDocument()
  await user.click(rail().getByRole('link', { name: 'Settings' }))
  await user.click(screen.getByRole('switch', { name: 'Gym' }))
  await user.click(rail().getByRole('link', { name: 'Dashboard' }))
  expect(main().getByRole('heading', { name: 'Gym' })).toBeInTheDocument()
  expect(main().getByText(/Full body/)).toBeInTheDocument()
})

it('shows college settings only when College is on', () => {
  const data = sampleData('2026-12-30')
  data.profile.modules = ['gym']
  signIn('a', data)
  open('/settings')
  expect(screen.queryByRole('heading', { name: 'Grade scale' })).not.toBeInTheDocument()
})

it('exports everything as one dated JSON file', async () => {
  const data = sampleData('2026-12-30')
  signIn('a', data)
  let file: Blob | undefined
  let name = ''
  URL.createObjectURL = vi.fn(blob => { file = blob as Blob; return 'blob:x' })
  URL.revokeObjectURL = vi.fn()
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download })
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-30T00:30:00+05:30'))
  open('/settings')
  await userEvent.click(screen.getByRole('button', { name: 'Export' }))
  vi.useRealTimers()
  click.mockRestore()
  expect(name).toBe('life-tracker-2026-12-30.json')
  const text = await new Promise<string>(done => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.readAsText(file!)
  })
  expect(JSON.parse(text)).toEqual({ version: 1, ...data })
})

it('deletes the account only after DELETE is typed, and changes nothing when it fails', async () => {
  const user = userEvent.setup()
  signIn('a', sampleData('2026-12-30'))
  open('/settings')
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
  const dialog = within(screen.getByRole('dialog'))
  const confirm = dialog.getByRole('button', { name: 'Delete everything' })
  expect(confirm).toBeDisabled()
  await user.type(dialog.getByRole('textbox'), 'delete')
  expect(confirm).toBeDisabled()
  await user.clear(dialog.getByRole('textbox'))
  await user.type(dialog.getByRole('textbox'), 'DELETE')

  h.invoke.mockResolvedValueOnce({ error: new Error('down') })
  await user.click(confirm)
  expect(await dialog.findByRole('alert')).toHaveTextContent('was not deleted')
  expect(h.invoke).toHaveBeenCalledWith('delete-account')
  expect(main().getByText('a@example.com')).toBeInTheDocument()

  h.invoke.mockResolvedValueOnce({ error: null })
  await user.click(confirm)
  expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
})

it('shows nothing of one account in the next', async () => {
  const user = userEvent.setup()
  signIn('a', sampleData('2026-12-30'))
  open('/settings')
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()

  signIn('b', empty())
  act(() => h.listener('SIGNED_IN', h.session))
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue(''))
  expect(document.body).not.toHaveTextContent('Sam')
})

it('runs the demo without signing in, and keeps its links inside it', async () => {
  render(<MemoryRouter basename="/demo" initialEntries={['/demo']}><App demo /></MemoryRouter>)
  expect(screen.getByText('Demo, nothing is saved.')).toBeInTheDocument()
  expect(main().getByText('Needs attention')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/')
  for (const link of rail().getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/^\/demo/)
  await userEvent.click(rail().getByRole('link', { name: 'Settings' }))
  expect(screen.queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument()
})

it('warns before signing out deletes unsaved gym sets, and an expired sign-in keeps them', async () => {
  const user = userEvent.setup()
  signIn('a', { ...empty(), profile: { ...empty().profile, name: 'A', setupDone: true } })
  localStorage.setItem('gym-unsaved:a:w', '{}')
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  open('/settings')
  await user.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(ask).toHaveBeenCalledOnce()
  expect(localStorage.getItem('gym-unsaved:a:w')).toBe('{}')

  ask.mockReturnValue(true)
  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
  expect(localStorage.getItem('gym-unsaved:a:w')).toBeNull()

  localStorage.setItem('gym-unsaved:a:w', '{}')
  act(() => h.listener('SIGNED_OUT', null))
  expect(localStorage.getItem('gym-unsaved:a:w')).toBe('{}')
  ask.mockRestore()
})
