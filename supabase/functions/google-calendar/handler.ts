// The routes of the google-calendar function. See docs/guide/google-calendar.md for how connecting is protected.
// Never log tokens, codes or event contents: error messages here are our own text and status numbers only.
import { bearer, connections, cors, type Deps, google, json, need, revoke, send, userOf } from '../_shared/common.ts'
import { type GoogleEvent, mapEvent } from './mapEvent.ts'

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]
const COOKIE = 'gc_flow'
const LIFE = 600 // seconds a started connection stays valid
const MAX_EVENTS = 2500
const MAX_CALENDARS = 100

class Reconnect extends Error {}

const encode = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const utf8 = (text: string) => new TextEncoder().encode(text)
const sha256 = async (text: string) => encode(await crypto.subtle.digest('SHA-256', utf8(text)))

// Signed with a key only the server has. The prefix keeps the signature useless for anything else.
async function sign(deps: Deps, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', utf8(need(deps, 'SUPABASE_SERVICE_ROLE_KEY')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return encode(await crypto.subtle.sign('HMAC', key, utf8(`google-calendar-state:${payload}`)))
}

interface State { u: string; h: string; e: number }

async function readState(deps: Deps, state: string): Promise<State | null> {
  const [payload, signature, extra] = state.split('.')
  if (!payload || !signature || extra !== undefined) return null
  // Comparing hashes keeps the comparison time independent of how much of a forgery was right.
  if (await sha256(signature) !== await sha256(await sign(deps, payload))) return null
  const read: State = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')))
  return read.e > Date.now() ? read : null
}

function cookie(deps: Deps, value: string, maxAge: number): string {
  const callback = new URL(need(deps, 'GOOGLE_CALLBACK_URL'))
  const path = callback.pathname.replace(/\/callback$/, '')
  return `${COOKIE}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${callback.protocol === 'https:' ? '; Secure' : ''}`
}

function redirect(location: string, setCookie?: string): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  if (setCookie) headers.set('Set-Cookie', setCookie)
  return new Response(null, { status: 303, headers })
}

const backToApp = (deps: Deps, result: 'connected' | 'failed', setCookie?: string) =>
  redirect(`${need(deps, 'APP_URL').replace(/\/+$/, '')}/settings?google=${result}`, setCookie)

// A form post from the app, not a fetch: only a page load can set a cookie on this address in every browser.
// The Origin check is what stops another site from starting a flow for its own account in someone's browser.
async function start(deps: Deps, req: Request): Promise<Response> {
  if (req.headers.get('Origin') !== new URL(need(deps, 'APP_URL')).origin) return new Response('Forbidden', { status: 403 })
  const user = await userOf(deps, new URLSearchParams(await req.text()).get('access_token'))
  if (!user) return backToApp(deps, 'failed')

  const secret = encode(crypto.getRandomValues(new Uint8Array(32))) // stays in this browser; also the PKCE verifier
  const hash = await sha256(secret)
  await connections(deps, 'POST', { on_conflict: 'user_id' }, { user_id: user, state_hash: hash })
  const payload = encode(utf8(JSON.stringify({ u: user, h: hash, e: Date.now() + LIFE * 1000 } satisfies State)))
  const url = `${google(deps).auth}?${new URLSearchParams({
    client_id: need(deps, 'GOOGLE_CLIENT_ID'),
    redirect_uri: need(deps, 'GOOGLE_CALLBACK_URL'),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state: `${payload}.${await sign(deps, payload)}`,
    code_challenge: hash,
    code_challenge_method: 'S256',
  })}`
  return redirect(url, cookie(deps, secret, LIFE))
}

// Where Google sends the browser back. It carries no sign-in token, so it trusts only the signed state
// together with the cookie set by `start` in this same browser.
async function callback(deps: Deps, req: Request): Promise<Response> {
  const query = new URL(req.url).searchParams
  const state = await readState(deps, query.get('state') ?? '')
  const secret = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(req.headers.get('Cookie') ?? '')?.[1]
  if (!state || !secret || await sha256(secret) !== state.h) return backToApp(deps, 'failed')

  // Used once: only the request that clears the hash carries on.
  const used = await connections(deps, 'PATCH', { user_id: `eq.${state.u}`, state_hash: `eq.${state.h}` }, { state_hash: null })
  const done = cookie(deps, '', 0)
  const code = query.get('code')
  if (!used.length || !code) return backToApp(deps, 'failed', done)

  const res = await send(deps, google(deps).token, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code', code, code_verifier: secret,
      client_id: need(deps, 'GOOGLE_CLIENT_ID'), client_secret: need(deps, 'GOOGLE_CLIENT_SECRET'),
      redirect_uri: need(deps, 'GOOGLE_CALLBACK_URL'),
    }),
  })
  const token = res.ok ? await res.json() : null
  if (!token?.refresh_token) return backToApp(deps, 'failed', done)
  // Google lets a person untick a permission. Half a connection is no use.
  const granted = String(token.scope ?? '').split(' ')
  if (!SCOPES.every(s => granted.includes(s))) {
    // Revoking ends every grant of this Google account, so not while an earlier connection exists.
    if (!used[0].refresh_token) await revoke(deps, token.refresh_token)
    return backToApp(deps, 'failed', done)
  }
  const saved = await connections(deps, 'PATCH', { user_id: `eq.${state.u}` }, { refresh_token: token.refresh_token })
  return backToApp(deps, saved.length ? 'connected' : 'failed', done)
}

async function accessToken(deps: Deps, refreshToken: string): Promise<string> {
  const res = await send(deps, google(deps).token, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token', refresh_token: refreshToken,
      client_id: need(deps, 'GOOGLE_CLIENT_ID'), client_secret: need(deps, 'GOOGLE_CLIENT_SECRET'),
    }),
  })
  const body = await res.json().catch(() => null)
  if (body?.error === 'invalid_grant') throw new Reconnect()
  if (!res.ok || !body?.access_token) throw new Error(`Google token answered ${res.status}`)
  return body.access_token
}

async function read(deps: Deps, token: string, path: string, query: Record<string, string>) {
  const res = await send(deps, `${google(deps).api}${path}?${new URLSearchParams(query)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401) throw new Reconnect()
  if (!res.ok) throw new Error(`Google Calendar answered ${res.status}`)
  return res.json()
}

async function listCalendars(deps: Deps, token: string) {
  const found: { id: string; name: string }[] = []
  let page = ''
  do {
    const body = await read(deps, token, '/users/me/calendarList', { maxResults: '250', ...(page && { pageToken: page }) })
    for (const c of body.items ?? []) found.push({ id: c.id, name: c.summaryOverride || c.summary || c.id })
    page = body.nextPageToken ?? ''
  } while (page && found.length < MAX_CALENDARS)
  return found
}

async function listEvents(deps: Deps, token: string, calendarId: string) {
  const day = 86_400_000
  const query: Record<string, string> = {
    singleEvents: 'true', orderBy: 'startTime', maxResults: String(MAX_EVENTS),
    timeMin: new Date(Date.now() - 30 * day).toISOString(), timeMax: new Date(Date.now() + 180 * day).toISOString(),
    fields: 'summary,nextPageToken,items(id,status,summary,description,location,htmlLink,start,end)',
  }
  const events: GoogleEvent[] = []
  for (;;) {
    const body = await read(deps, token, `/calendars/${encodeURIComponent(calendarId)}/events`, query)
    events.push(...(body.items ?? []))
    const more = !!body.nextPageToken
    const name = typeof body.summary === 'string' ? body.summary : ''
    if (events.length >= MAX_EVENTS) return { name, events: events.slice(0, MAX_EVENTS), cut: more || events.length > MAX_EVENTS }
    if (!more) return { name, events, cut: false }
    query.pageToken = body.nextPageToken
  }
}

function validRequest(body: unknown): { calendars: string[]; timeZone: string } | null {
  const { calendars, timeZone } = (body ?? {}) as { calendars?: unknown; timeZone?: unknown }
  // "." and ".." would change the path of the request to Google.
  if (!Array.isArray(calendars) || calendars.length > MAX_CALENDARS || typeof timeZone !== 'string') return null
  if (!calendars.every(id => typeof id === 'string' && id && id !== '.' && id !== '..')) return null
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
  } catch {
    return null
  }
  return { calendars, timeZone }
}

async function signedIn(deps: Deps, req: Request, route: string): Promise<Response> {
  const user = await userOf(deps, bearer(req))
  if (!user) return json(deps, { error: 'signed_out' }, 401)
  const [row] = await connections(deps, 'GET', { user_id: `eq.${user}`, select: 'refresh_token' })

  if (route === 'disconnect') {
    const revoked = row?.refresh_token ? await revoke(deps, row.refresh_token) : true
    await connections(deps, 'DELETE', { user_id: `eq.${user}` })
    return json(deps, { revoked })
  }

  // The app posts the connect form here. It must be the same address as the callback, or the cookie is lost.
  const startUrl = need(deps, 'GOOGLE_CALLBACK_URL').replace(/callback$/, 'start')
  if (!row?.refresh_token) return json(deps, { error: 'not_connected', startUrl }, 409)
  try {
    if (route === 'calendars') {
      const token = await accessToken(deps, row.refresh_token)
      return json(deps, { calendars: await listCalendars(deps, token), startUrl })
    }
    const asked = validRequest(await req.json().catch(() => null))
    if (!asked) return json(deps, { error: 'bad_request' }, 400)
    const token = await accessToken(deps, row.refresh_token)
    const results = await Promise.allSettled(asked.calendars.map(id => listEvents(deps, token, id)))
    const lost = results.find(r => r.status === 'rejected' && r.reason instanceof Reconnect)
    if (lost) throw new Reconnect()
    return json(deps, {
      items: results.flatMap((r, i) => r.status === 'fulfilled'
        ? r.value.events.map(e => mapEvent(e, asked.calendars[i], 'events', asked.timeZone)).filter(Boolean)
        : []),
      names: Object.fromEntries(asked.calendars.flatMap((id, i) => { const r = results[i]; return r.status === 'fulfilled' ? [[id, r.value.name]] : [] })),
      failed: asked.calendars.filter((_, i) => results[i].status === 'rejected'),
      cut: asked.calendars.filter((_, i) => { const r = results[i]; return r.status === 'fulfilled' && r.value.cut }),
    })
  } catch (error) {
    if (error instanceof Reconnect) return json(deps, { error: 'reconnect', startUrl }, 409)
    throw error
  }
}

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async req => {
    const route = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? ''
    try {
      if (route === 'callback' && req.method === 'GET') return await callback(deps, req)
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(deps) })
      if (req.method !== 'POST') return json(deps, { error: 'not_found' }, 404)
      if (route === 'start') return await start(deps, req)
      if (['calendars', 'events', 'disconnect'].includes(route)) return await signedIn(deps, req, route)
      return json(deps, { error: 'not_found' }, 404)
    } catch (error) {
      console.error(`google-calendar ${route}: ${error instanceof Error ? error.message : 'failed'}`)
      // The browser is on this page, not in the app, after these two.
      if (route === 'callback' || route === 'start') return backToApp(deps, 'failed')
      return json(deps, { error: 'failed' }, 502)
    }
  }
}
