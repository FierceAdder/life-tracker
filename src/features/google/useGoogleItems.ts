// Google Calendar events, shared by everything that shows items. Fetched once however many components ask,
// kept in localStorage for offline viewing, and never written to the store's records.
// The browser never holds a Google token: it asks our edge function, which does.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { asModule } from '../../../supabase/functions/google-calendar/mapEvent'
import { useStore } from '../../data/StoreContext'
import { supabase } from '../../data/supabaseClient'
import type { Item } from '../../data/types'

const CACHE = 'life-tracker:google'
const STALE = 10 * 60_000

interface State {
  userId: string | null
  connection: 'unknown' | 'signed_out' | 'not_connected' | 'connected' | 'reconnect' | 'error'
  startUrl: string | null                            // where the connect form goes
  calendars: { id: string; name: string }[] | null   // as last listed by Google
  items: Item[]
  failed: string[]                                   // calendar ids that did not load
  cut: string[]                                      // calendar ids with more events than the limit
  busy: boolean
}

const empty: State = { userId: null, connection: 'unknown', startUrl: null, calendars: null, items: [], failed: [], cut: [], busy: false }
// One shared array, so callers that memoise on the result do not recompute on every render.
const none: Item[] = []

let state = empty
let generation = 0                 // answers that started before a clear are thrown away
let asked: string | null = null    // the calendars of the latest fetch; null until one has run since the app opened
let askedAt = 0
let wanted: string[] = []          // the calendars switched on now
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach(l => l())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Forgets every Google event on this device. Runs by itself at sign-out and on disconnect. */
export function clearGoogleCache() {
  generation++
  asked = null
  try { localStorage.removeItem(CACHE) } catch { /* blocked storage */ }
  state = empty
  listeners.forEach(l => l())
}

supabase?.auth.onAuthStateChange(event => {
  if (event === 'SIGNED_OUT') clearGoogleCache()
})

function readCache(): { userId: string; items: Item[] } | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null')
  } catch {
    return null
  }
}

function writeCache() {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ userId: state.userId, items: state.items }))
  } catch {
    try { localStorage.removeItem(CACHE) } catch { /* blocked */ }
  }
}

/** Makes what is held belong to whoever is signed in now. False when nobody is. */
async function claim(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  const saved = readCache()
  if (userId) {
    if (state.userId === userId) return true
    if ((state.userId && state.userId !== userId) || (saved && saved.userId !== userId)) clearGoogleCache()
    const mine = saved?.userId === userId ? saved.items : []
    set({ userId, items: mine, connection: 'unknown' })
    return true
  }
  // Offline with an expired sign-in gives an error, not a sign-out: keep showing what was saved.
  if (error) {
    if (saved && !state.userId) set({ userId: saved.userId, items: saved.items, connection: 'error' })
  } else if (saved || state.connection !== 'signed_out') { // many callers ask; change nothing twice
    clearGoogleCache()
    set({ connection: 'signed_out' })
  }
  return false
}

// What a failed call means for the connection.
async function problem(error: unknown): Promise<Partial<State>> {
  const response = (error as { context?: unknown }).context
  const body = response instanceof Response ? await response.json().catch(() => null) : null
  if (body?.error === 'reconnect') return { connection: 'reconnect', startUrl: body.startUrl }
  if (body?.error === 'not_connected') return { connection: 'not_connected', startUrl: body.startUrl, items: [], calendars: null }
  return { connection: 'error' }
}

export async function loadCalendars(): Promise<void> {
  if (!await claim()) return
  const started = generation
  const { data, error } = await supabase!.functions.invoke('google-calendar/calendars')
  const patch: Partial<State> = error
    ? await problem(error)
    : { connection: 'connected', calendars: data.calendars, startUrl: data.startUrl }
  if (started !== generation) return
  set(patch)
  if (patch.items) writeCache()
}

export async function loadEvents(ids: string[] = wanted): Promise<void> {
  if (!ids.length || !supabase) return
  const key = JSON.stringify(ids)
  if (state.busy && asked === key) return
  asked = key
  askedAt = Date.now()
  const started = generation
  set({ busy: true })
  const { data, error } = await supabase.functions.invoke('google-calendar/events', {
    body: { calendars: ids, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  })
  const patch: Partial<State> = error ? await problem(error) : {
    connection: 'connected',
    failed: data.failed,
    cut: data.cut,
    // A calendar that did not load keeps what it had.
    items: [...data.items, ...state.items.filter(i => data.failed.some((id: string) => i.id.startsWith(`g:${id}:`)))],
  }
  if (started !== generation || asked !== key) return // cleared, or a newer request is on its way
  set({ ...patch, busy: false })
  writeCache()
}

/** Asks Google for one calendar that may not be in the person's own list. Its name, or null when it cannot be read. */
export async function findCalendar(id: string): Promise<string | null> {
  if (!supabase) return null
  const { data, error } = await supabase.functions.invoke('google-calendar/events', {
    body: { calendars: [id], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  })
  if (error) throw error
  return data.failed.includes(id) ? null : data.names?.[id] || id
}

async function open(ids: string[]) {
  wanted = ids
  if (ids.length && asked !== JSON.stringify(ids) && await claim()) await loadEvents(ids)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - askedAt > STALE) void loadEvents()
  })
}

export async function disconnectGoogle(): Promise<{ revoked: boolean }> {
  const { data, error } = await supabase!.functions.invoke('google-calendar/disconnect')
  if (error) throw error
  const { userId, startUrl } = state
  clearGoogleCache()
  set({ userId, startUrl, connection: 'not_connected' })
  return data
}

/** Sends the browser to Google. A form post, so the function can set the cookie that ties the flow to this browser. */
export async function connectGoogle(): Promise<void> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  if (!token || !state.startUrl) throw new Error('Not signed in')
  const form = document.createElement('form')
  form.method = 'post'
  form.action = state.startUrl
  const field = document.createElement('input')
  field.type = 'hidden'
  field.name = 'access_token'
  field.value = token
  form.append(field)
  document.body.append(form)
  form.submit()
}

export const useGoogle = () => useSyncExternalStore(subscribe, () => state)

export function useGoogleItems(): Item[] {
  const calendars = useStore().data.profile.googleCalendars
  const { items } = useGoogle()
  const ids = JSON.stringify(calendars.filter(c => c.shown).map(c => c.id).sort())
  useEffect(() => { void open(JSON.parse(ids)) }, [ids])
  return useMemo(() => {
    const shown = items.flatMap(item => {
      const calendar = calendars.find(c => c.shown && item.id.startsWith(`g:${c.id}:`))
      return calendar ? [asModule(item, calendar.module)] : []
    })
    return shown.length ? shown : none
  }, [items, calendars])
}
