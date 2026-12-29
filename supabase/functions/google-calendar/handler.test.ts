// @vitest-environment node
// The functions against a stand-in for the sign-in server, the database and Google.
import { createHandler as createDeletion } from '../delete-account/handler'
import { google } from '../_shared/common'
import { createHandler } from './handler'

const APP = 'http://app.test'
const BASE = 'http://fn.test/functions/v1/google-calendar'
const env = {
  SUPABASE_URL: 'http://db.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service-secret',
  GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'client-secret', APP_URL: APP, GOOGLE_CALLBACK_URL: `${BASE}/callback`,
}
const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const users: Record<string, string> = { 'jwt-a': A, 'jwt-b': B }
const SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly'

let rows: Map<string, { refresh_token: string | null; state_hash: string | null }>
let deleted: string[], revoked: string[], tokenRequests: URLSearchParams[], scope: string, dead: Set<string>
let events: Record<string, object[][]> // calendar id -> pages

async function fakeFetch(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input))
  const headers = new Headers(init.headers)
  const method = init.method ?? 'GET'
  const auth = headers.get('Authorization')?.replace('Bearer ', '') ?? ''
  if (url.host === 'db.test') {
    if (url.pathname === '/auth/v1/user') return users[auth] ? Response.json({ id: users[auth] }) : new Response('{}', { status: 401 })
    if (auth !== 'service-secret') return new Response('{}', { status: 403 })
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      const id = url.pathname.split('/').pop()!
      deleted.push(id)
      rows.delete(id)
      return Response.json({})
    }
    const eq = (key: string) => url.searchParams.get(key)?.replace('eq.', '')
    const body = init.body ? JSON.parse(String(init.body)) : {}
    const id = eq('user_id') ?? body.user_id
    let row = rows.get(id)
    if (method === 'POST') rows.set(id, row = { refresh_token: null, state_hash: null, ...row, ...body })
    if (!row || (eq('state_hash') && row.state_hash !== eq('state_hash'))) return Response.json([])
    const before = { ...row } // `returning` shows the new row, but the old token survives this update
    if (method === 'PATCH') Object.assign(row, body)
    if (method === 'DELETE') rows.delete(id)
    return Response.json([method === 'PATCH' ? { ...before, ...body } : before])
  }
  if (url.pathname === '/token') {
    const form = init.body as URLSearchParams
    tokenRequests.push(form)
    if (form.get('grant_type') === 'authorization_code') {
      return Response.json({ refresh_token: `refresh-of-${form.get('code')}`, access_token: 'x', scope })
    }
    const refresh = form.get('refresh_token')!
    return dead.has(refresh) ? Response.json({ error: 'invalid_grant' }, { status: 400 }) : Response.json({ access_token: `access-of-${refresh}` })
  }
  if (url.pathname === '/revoke') {
    revoked.push((init.body as URLSearchParams).get('token')!)
    return Response.json({})
  }
  if (url.pathname.endsWith('/calendarList')) return Response.json({ items: [{ id: 'c1', summary: 'Contests', summaryOverride: 'CF' }] })
  const calendar = decodeURIComponent(url.pathname.split('/').at(-2)!)
  const pages = events[calendar]
  if (!pages) return new Response('{}', { status: 404 })
  const page = Number(url.searchParams.get('pageToken') ?? 0)
  return Response.json({ items: pages[page], ...(page + 1 < pages.length && { nextPageToken: String(page + 1) }) })
}

const deps = { env, fetch: fakeFetch as typeof fetch }
const handle = createHandler(deps)
const remove = createDeletion(deps)

beforeEach(() => {
  rows = new Map()
  deleted = []; revoked = []; tokenRequests = []; scope = SCOPE; dead = new Set(); events = {}
})
afterEach(() => vi.useRealTimers())

const startRequest = (token: string, origin = APP) => handle(new Request(`${BASE}/start`, {
  method: 'POST', headers: { Origin: origin }, body: new URLSearchParams({ access_token: token }),
}))

async function begin(token = 'jwt-a') {
  const res = await startRequest(token)
  const google = new URL(res.headers.get('Location')!)
  const setCookie = res.headers.get('Set-Cookie')!
  return { google, state: google.searchParams.get('state')!, cookie: setCookie.split(';')[0], setCookie }
}

async function comeBack(state: string, cookie: string | null, query = 'code=code1') {
  const res = await handle(new Request(`${BASE}/callback?state=${encodeURIComponent(state)}&${query}`, {
    headers: cookie ? { Cookie: `other=1; ${cookie}` } : {},
  }))
  expect(res.status).toBe(303)
  return res.headers.get('Location')!.replace(`${APP}/settings?google=`, '')
}

const call = (route: string, token: string | null, body?: unknown, by = handle) => by(new Request(`${BASE}/${route}`, {
  method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {},
  body: body === undefined ? undefined : JSON.stringify(body),
}))

const connect = async (token = 'jwt-a', code = 'code1') => {
  const flow = await begin(token)
  expect(await comeBack(flow.state, flow.cookie, `code=${code}`)).toBe('connected')
}

test('connecting asks for read-only access and keeps the token on the server', async () => {
  const flow = await begin()
  const q = flow.google.searchParams
  expect(flow.google.origin).toBe('https://accounts.google.com')
  expect(q.get('redirect_uri')).toBe(`${BASE}/callback`)
  expect(q.get('scope')).toBe(SCOPE)
  expect([q.get('access_type'), q.get('prompt'), q.get('code_challenge_method')]).toEqual(['offline', 'consent', 'S256'])
  expect(flow.setCookie).toMatch(/^gc_flow=[\w-]{43}; Path=\/functions\/v1\/google-calendar; Max-Age=600; HttpOnly; SameSite=Lax$/)

  expect(await comeBack(flow.state, flow.cookie)).toBe('connected')
  expect(rows.get(A)).toMatchObject({ refresh_token: 'refresh-of-code1', state_hash: null })
  expect(tokenRequests[0].get('code_verifier')).toBe(flow.cookie.split('=')[1])
})

test('only the app’s own pages can start a connection, and only for a signed-in person', async () => {
  for (const origin of ['http://evil.test', 'null']) {
    const res = await startRequest('jwt-a', origin)
    expect(res.status).toBe(403)
    expect(res.headers.get('Set-Cookie')).toBeNull()
  }
  const res = await startRequest('forged')
  expect(res.headers.get('Location')).toBe(`${APP}/settings?google=failed`)
  expect(res.headers.get('Set-Cookie')).toBeNull()
  expect(rows.size).toBe(0)
})

test('forged and altered state is refused', async () => {
  const a = await begin()
  const [payload, signature] = a.state.split('.')
  const other = btoa(JSON.stringify({ ...JSON.parse(atob(payload)), u: B }))
  for (const state of ['', 'x.y', 'nonsense', payload, `${payload}.${signature}x`, `${other}.${signature}`, `${a.state}.z`]) {
    expect(await comeBack(state, a.cookie)).toBe('failed')
  }
  expect(tokenRequests).toHaveLength(0)
  expect(await comeBack(a.state, a.cookie)).toBe('connected')
})

test('state expires after 10 minutes', async () => {
  vi.useFakeTimers()
  const a = await begin()
  vi.setSystemTime(Date.now() + 10 * 60_000 + 1)
  expect(await comeBack(a.state, a.cookie)).toBe('failed')
  expect(tokenRequests).toHaveLength(0)
})

test('state works once', async () => {
  const a = await begin()
  expect(await comeBack(a.state, a.cookie, 'code=first')).toBe('connected')
  expect(await comeBack(a.state, a.cookie, 'code=second')).toBe('failed')
  expect(rows.get(A)!.refresh_token).toBe('refresh-of-first')
})

test('one person’s link cannot attach the Google account of whoever opens it', async () => {
  const attacker = await begin('jwt-a')
  // The other person has no cookie, or one from a flow of their own.
  expect(await comeBack(attacker.state, null)).toBe('failed')
  const victim = await begin('jwt-b')
  expect(await comeBack(attacker.state, victim.cookie)).toBe('failed')
  expect(rows.get(A)!.refresh_token).toBeNull()
  expect(tokenRequests).toHaveLength(0)
})

test('saying no at Google, or unticking a permission, does not connect', async () => {
  const a = await begin()
  expect(await comeBack(a.state, a.cookie, 'error=access_denied')).toBe('failed')
  scope = SCOPE.split(' ')[0]
  const b = await begin()
  expect(await comeBack(b.state, b.cookie)).toBe('failed')
  expect(rows.get(A)!.refresh_token).toBeNull()
  expect(revoked).toEqual(['refresh-of-code1'])
})

test('every other route needs a real sign-in token', async () => {
  await connect()
  for (const route of ['calendars', 'events', 'disconnect']) {
    for (const token of [null, 'forged', 'service-secret']) {
      expect((await call(route, token)).status).toBe(401)
      expect((await call('', token, undefined, remove)).status).toBe(401)
    }
  }
  expect(deleted).toEqual([])
  expect(revoked).toEqual([])
})

test('calendars lists names and never a token', async () => {
  await connect()
  const res = await call('calendars', 'jwt-a')
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe(APP)
  const text = await res.text()
  expect(JSON.parse(text)).toEqual({ calendars: [{ id: 'c1', name: 'CF' }], startUrl: `${BASE}/start` })
  expect(text).not.toMatch(/refresh|access-of/)
  const none = await call('calendars', 'jwt-b')
  expect([none.status, (await none.json()).error]).toEqual([409, 'not_connected'])
})

const day = (id: string) => ({ id, start: { date: '2027-01-05' }, end: { date: '2027-01-06' } })

test('events follows pages, caps each calendar and keeps the others when one fails', async () => {
  await connect()
  events = {
    paged: [[day('1')], [day('2'), { id: '3', status: 'cancelled' }]],
    huge: [Array.from({ length: 2000 }, (_, i) => day(`a${i}`)), Array.from({ length: 600 }, (_, i) => day(`b${i}`))],
  }
  const res = await call('events', 'jwt-a', { calendars: ['paged', 'gone', 'huge'], timeZone: 'Asia/Kolkata' })
  const body = await res.json()
  expect(body.items.filter((i: { id: string }) => i.id.startsWith('g:paged:')).map((i: { id: string }) => i.id)).toEqual(['g:paged:1', 'g:paged:2'])
  expect(body.items).toHaveLength(2502)
  expect(body.failed).toEqual(['gone'])
  expect(body.cut).toEqual(['huge'])
})

test('events refuses a bad request', async () => {
  await connect()
  for (const body of [{}, { calendars: ['..'], timeZone: 'UTC' }, { calendars: ['c'], timeZone: 'Mars/Base' }, { calendars: [1], timeZone: 'UTC' }]) {
    expect((await call('events', 'jwt-a', body)).status).toBe(400)
  }
})

test('a revoked or expired token asks to reconnect and keeps the connection', async () => {
  await connect()
  dead.add('refresh-of-code1')
  for (const route of ['calendars', 'events']) {
    const res = await call(route, 'jwt-a', { calendars: ['c1'], timeZone: 'UTC' })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'reconnect', startUrl: `${BASE}/start` })
  }
})

test('disconnect revokes and deletes only your own connection', async () => {
  await connect('jwt-a', 'a')
  await connect('jwt-b', 'b')
  expect(await (await call('disconnect', 'jwt-b', { user_id: A })).json()).toEqual({ revoked: true })
  expect(revoked).toEqual(['refresh-of-b'])
  expect([...rows.keys()]).toEqual([A])
})

test('delete-account ignores any id in the request', async () => {
  await connect('jwt-a', 'a')
  await connect('jwt-b', 'b')
  const res = await remove(new Request(`http://fn.test/functions/v1/delete-account?user_id=${A}`, {
    method: 'POST', headers: { Authorization: 'Bearer jwt-b' }, body: JSON.stringify({ user_id: A, id: A }),
  }))
  expect(await res.json()).toEqual({ deleted: true, revoked: true })
  expect(deleted).toEqual([B])
  expect(revoked).toEqual(['refresh-of-b'])
  expect(rows.get(A)!.refresh_token).toBe('refresh-of-a')
})

test('a fake Google is only ever used on the local stack', () => {
  const at = (SUPABASE_URL: string, GOOGLE_FAKE_BASE: string) => google({ fetch, env: { SUPABASE_URL, GOOGLE_FAKE_BASE } }).token
  expect(at('http://kong:8000', 'http://host.docker.internal:4999')).toBe('http://host.docker.internal:4999/token')
  expect(at('https://abc.supabase.co', 'http://host.docker.internal:4999')).toBe('https://oauth2.googleapis.com/token')
  expect(at('http://kong:8000', 'https://evil.test')).toBe('https://oauth2.googleapis.com/token')
})
