// The real supabase-js client with a fake network: what shows when the saved sign-in cannot be refreshed.
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { sampleData } from '../data/sample'

const KEY = 'sb-sb-auth-token'
const user = { id: 'u1', email: 'sam@example.com', user_metadata: {}, app_metadata: {}, aud: 'authenticated' }
const session = (expiresIn: number) => ({
  access_token: 'a.b.c', refresh_token: 'r1', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + expiresIn, user,
})

let network: 'down' | 'rejects' | 'up'
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-30T10:00:00+05:30'))
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_URL', 'http://sb.test')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
  vi.stubGlobal('WebSocket', class { close() {} send() {} })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (network === 'down') throw new TypeError('Failed to fetch')
    const url = String(input)
    if (url.includes('/auth/v1/token')) {
      return network === 'rejects'
        ? reply(400, { code: 'refresh_token_not_found', error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })
        : reply(200, { ...session(3600), refresh_token: 'r2' })
    }
    return reply(200, [])
  }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  localStorage.setItem('life-tracker:data:u1', JSON.stringify(sampleData('2026-12-30')))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))
async function open() {
  const { default: App } = await import('./App')
  render(<MemoryRouter><App /></MemoryRouter>)
  await wait(40)
}
const signIn = () => screen.queryByRole('button', { name: 'Continue with Google' })
const OFFLINE = "Offline. Showing your last saved data; changes can't be saved."

it('shows saved data read-only when the refresh cannot reach the server, and recovers by itself', async () => {
  network = 'down'
  localStorage.setItem(KEY, JSON.stringify(session(-60)))
  await open()
  expect(signIn()).not.toBeInTheDocument()
  expect(screen.getByText(OFFLINE)).toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveTextContent('Needs attention')

  network = 'up'
  await wait(120)
  expect(JSON.parse(localStorage.getItem(KEY)!).refresh_token).toBe('r2')
  expect(signIn()).not.toBeInTheDocument()
})

it('asks to sign in when the server rejects the session', async () => {
  network = 'rejects'
  localStorage.setItem(KEY, JSON.stringify(session(-60)))
  await open()
  expect(signIn()).toBeInTheDocument()
})

it('asks to sign in when no session is stored, even offline with data cached', async () => {
  network = 'down'
  await open()
  expect(signIn()).toBeInTheDocument()
})

it("never shows another person's cached data", async () => {
  network = 'down'
  localStorage.setItem(KEY, JSON.stringify({ ...session(-60), user: { ...user, id: 'u2' } }))
  await open()
  expect(signIn()).toBeInTheDocument()
})
