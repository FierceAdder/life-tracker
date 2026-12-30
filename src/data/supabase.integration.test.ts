// @vitest-environment node
// Needs the local database: npm run db:start, then npm run test:db.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { act, renderHook, waitFor } from '@testing-library/react'
import { execFileSync } from 'node:child_process'
import { StrictMode } from 'react'
import { DEFAULT_PROFILE, newId, newItem, type Item } from './types'

// Node, plus a page from jsdom. Vitest's jsdom environment also replaces Event, which breaks the realtime WebSocket.
vi.hoisted(() => {
  const { JSDOM } = process.getBuiltinModule('node:module').createRequire(import.meta.url)('jsdom')
  const { window } = new JSDOM('', { url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'localStorage']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? window : window[key] })
  }
})

type Person = { id: string; db: SupabaseClient; email: string }

let url = '', anonKey = ''
let admin: SupabaseClient
let app: SupabaseClient // the client the app itself uses
let useSupabaseStore: typeof import('./supabaseStore').useSupabaseStore
const people: Person[] = []
const password = 'local-test-password'

// Each with its own storage key, or they warn about sharing one.
const separate = () => ({ auth: { persistSession: false, autoRefreshToken: false, storageKey: newId() } })
const plain = () => createClient(url, anonKey, separate())

async function person(): Promise<Person> {
  const db = plain()
  const email = `${newId()}@test.local`
  const { data, error } = await db.auth.signUp({ email, password })
  if (error) throw error
  const p = { id: data.user!.id, db, email }
  people.push(p)
  return p
}

// Signs the app's client in as a brand new person. `db` stays signed in as their "other device".
async function signedIn(): Promise<Person> {
  const p = await person()
  const { error } = await app.auth.signInWithPassword({ email: p.email, password })
  if (error) throw error
  return p
}

const item = (title: string, patch: Partial<Item> = {}) => newItem({ module: 'events', kind: 'task', title, ...patch })
const row = (p: Person, id: string, kind: string, data: unknown) => ({ user_id: p.id, id, kind, data })
const put = async (p: Person, id: string, kind: string, data: unknown) => {
  const { error } = await p.db.from('records').upsert(row(p, id, kind, data))
  if (error) throw error
}
const stored = async (p: Person, id: string) =>
  (await p.db.from('records').select('data').eq('id', id).maybeSingle()).data?.data
const count = async (p: Person) =>
  (await p.db.from('records').select('*', { count: 'exact', head: true })).count

async function open(userId: string) {
  const hook = renderHook(() => useSupabaseStore(userId), { wrapper: StrictMode })
  await waitFor(() => expect(hook.result.current.status).toBe('ready'))
  return hook
}

const offline = (value: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(!value)
  act(() => { window.dispatchEvent(new window.Event(value ? 'offline' : 'online')) })
}

// Holds back the response of the next matching request until release() is called.
function hold(method: string) {
  const real = globalThis.fetch
  let release = () => {}
  const gate = new Promise<void>(r => { release = r })
  const held = { release: () => release(), started: false }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const match = !held.started && (init?.method ?? 'GET') === method && String(input).includes('/rest/v1/records')
    if (match) held.started = true
    const response = await real(input, init)
    if (match) await gate
    return response
  })
  return held
}

beforeAll(async () => {
  const status = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }))
  url = status.API_URL
  anonKey = status.ANON_KEY
  admin = createClient(url, status.SERVICE_ROLE_KEY, separate())
  vi.stubEnv('VITE_SUPABASE_URL', url)
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', anonKey)
  app = (await import('./supabaseClient')).supabase!
  useSupabaseStore = (await import('./supabaseStore')).useSupabaseStore
})

afterEach(() => { vi.restoreAllMocks() })

afterAll(async () => {
  await app.auth.signOut()
  for (const p of people) await admin.auth.admin.deleteUser(p.id)
})

describe('privacy', () => {
  it('keeps one person out of another person\'s records', async () => {
    const a = await person(), b = await person()
    await put(a, 'secret', 'items', { title: 'mine' })

    expect((await b.db.from('records').select().eq('user_id', a.id)).data).toEqual([])
    await b.db.from('records').update({ data: { title: 'changed' } }).eq('user_id', a.id)
    await b.db.from('records').delete().eq('user_id', a.id)
    await b.db.rpc('remove_record', { record_kind: 'items', record_id: 'secret' })
    expect((await b.db.from('records').insert(row(a, 'planted', 'items', {}))).error).not.toBeNull()
    expect((await b.db.from('records').upsert(row(a, 'secret', 'items', { title: 'changed' }))).error).not.toBeNull()
    // nor can B move a row of their own into A's account
    await put(b, 'gift', 'items', {})
    expect((await b.db.from('records').update({ user_id: a.id }).eq('id', 'gift')).error).not.toBeNull()

    expect(await stored(a, 'secret')).toEqual({ title: 'mine' })
    expect(await count(a)).toBe(1)
  })

  it('gives a signed-out visitor no reads or writes at all', async () => {
    const a = await person()
    await put(a, 'secret', 'items', { title: 'mine' })
    const out = plain()
    const results = [
      await out.from('records').select(),
      await out.from('records').insert(row(a, 'planted', 'items', {})),
      await out.from('records').update({ data: {} }).eq('user_id', a.id),
      await out.from('records').delete().eq('user_id', a.id),
      await out.rpc('remove_record', { record_kind: 'items', record_id: 'secret' }),
    ]
    for (const r of results) expect(r.error?.code).toBe('42501')
    expect(await stored(a, 'secret')).toEqual({ title: 'mine' })
  })

  it('refuses an oversized row and an unknown kind', async () => {
    const a = await person()
    const big = await a.db.from('records').insert(row(a, 'big', 'items', { note: 'x'.repeat(101 * 1024) }))
    expect(big.error?.code).toBe('23514')
    const odd = await a.db.from('records').insert(row(a, 'odd', 'secrets', {}))
    expect(odd.error?.code).toBe('23514')
    expect(await count(a)).toBe(0)
  })

  it('keeps and removes a plan', async () => {
    const a = await person()
    await put(a, 'plan', 'plans', { id: 'plan', tasks: [] })
    expect(await stored(a, 'plan')).toEqual({ id: 'plan', tasks: [] })
    await a.db.rpc('remove_record', { record_kind: 'plans', record_id: 'plan' })
    expect(await count(a)).toBe(0)
  })

  it('tells only the owner that something changed', async () => {
    const a = await person(), b = await person()
    const heard: string[] = []
    const listen = async (who: Person, label: string) => {
      await who.db.realtime.setAuth()
      return new Promise<string>(resolve => {
        who.db.channel(`records:${a.id}`, { config: { private: true } })
          .on('broadcast', { event: 'change' }, message => heard.push(`${label} ${JSON.stringify(message.payload)}`))
          .subscribe(status => { if (status !== 'CLOSED') resolve(status) })
      })
    }
    expect(await listen(a, 'owner')).toBe('SUBSCRIBED')
    expect(await listen(b, 'stranger')).toBe('CHANNEL_ERROR')
    await put(a, 'x', 'items', { title: 'private' })
    await a.db.from('records').delete().eq('id', 'x')
    await waitFor(() => expect(heard.length).toBeGreaterThanOrEqual(2), { timeout: 5000 })
    for (const message of heard) expect(message).toMatch(/^owner /)
    expect(heard.join()).not.toContain('private')
    await a.db.removeAllChannels()
    await b.db.removeAllChannels()
  }, 20000)
})

describe('the synced store', () => {
  it('starts a new account from the defaults and saves the same id only once', async () => {
    const a = await signedIn()
    const { result } = await open(a.id)
    expect(result.current.data.profile).toEqual(DEFAULT_PROFILE)

    const task = item('Buy charger')
    await act(() => result.current.save('items', task))
    await act(() => result.current.save('items', { ...task, title: 'Buy a charger' }))
    expect(result.current.data.items).toEqual([{ ...task, title: 'Buy a charger' }])
    expect(await stored(a, task.id)).toEqual({ ...task, title: 'Buy a charger' })
    expect(await count(a)).toBe(1)
  })

  it('loads rows in the order they were made, which saving again does not change', async () => {
    const a = await signedIn()
    // ids that sort the other way round from when they were made
    const [first, second] = [item('first', { id: `z${newId()}` }), item('second', { id: `a${newId()}` })]
    await put(a, first.id, 'items', first)
    await put(a, second.id, 'items', second)
    const made = async () => (await a.db.from('records').select('created_at').eq('id', first.id).single()).data!.created_at
    const before = await made()
    const { result } = await open(a.id)
    await act(() => result.current.save('items', { ...first, title: 'first, edited' }))
    expect(await made()).toBe(before)
    await waitFor(() => expect(result.current.data.items.map(i => i.title)).toEqual(['first, edited', 'second']))
  })

  it('loads all of 1,250 records', async () => {
    const a = await signedIn()
    const rows = Array.from({ length: 1250 }, (_, i) => {
      const x = item(`task ${i}`)
      return row(a, x.id, 'items', x)
    })
    expect((await a.db.from('records').insert(rows)).error).toBeNull()
    const { result } = await open(a.id)
    expect(result.current.data.items).toHaveLength(1250)
  }, 20000)

  it('shows what another device saves and removes within 5 seconds', async () => {
    const a = await signedIn()
    const { result } = await open(a.id)
    await act(() => new Promise(r => setTimeout(r, 1500))) // let the channel join
    const task = item('From the phone')
    await put(a, task.id, 'items', task)
    await waitFor(() => expect(result.current.data.items).toEqual([task]), { timeout: 5000 })
    await a.db.from('records').delete().eq('id', task.id)
    await waitFor(() => expect(result.current.data.items).toEqual([]), { timeout: 5000 })
  }, 20000)

  it('rejects a failed save and puts the old value back', async () => {
    const a = await signedIn()
    const task = item('Small')
    await put(a, task.id, 'items', task)
    const { result } = await open(a.id)
    let failed: unknown
    await act(async () => {
      await result.current.save('items', { ...task, note: 'x'.repeat(101 * 1024) }).catch(e => { failed = e })
    })
    expect(failed).toBeTruthy()
    expect(result.current.data.items).toEqual([task])
    expect(await stored(a, task.id)).toEqual(task)
  })

  it('shows the last data offline and rejects saves at once without queueing them', async () => {
    const a = await signedIn()
    const task = item('Kept')
    await put(a, task.id, 'items', task)
    const { result } = await open(a.id)
    offline(true)
    expect(result.current.status).toBe('offline')
    await act(async () => {
      await expect(result.current.save('items', item('Never sent'))).rejects.toThrow('offline')
      await expect(result.current.remove('items', task.id)).rejects.toThrow('offline')
    })
    expect(result.current.data.items).toEqual([task])
    offline(false)
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(await count(a)).toBe(1)
  })

  it('shows the cached data when the server cannot be reached', async () => {
    const a = await signedIn()
    const task = item('Cached')
    await put(a, task.id, 'items', task)
    ;(await open(a.id)).unmount()
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useSupabaseStore(a.id))
    expect(result.current.data.items).toEqual([task])
    await waitFor(() => expect(result.current.status).toBe('offline'), { timeout: 10000 })
    expect(result.current.data.items).toEqual([task])
  }, 20000)

  it('never shows a failed load as an empty account', async () => {
    await signedIn()
    const other = await person()
    await put(other, 'profile', 'profile', { ...DEFAULT_PROFILE, name: 'Other', setupDone: true })
    const { result } = renderHook(() => useSupabaseStore(other.id)) // not who is signed in
    await waitFor(() => expect(result.current.status).toBe('offline'), { timeout: 10000 })
    expect(result.current.status).not.toBe('ready')
    await act(async () => {
      await expect(result.current.saveProfile({ setupDone: true })).rejects.toThrow('not loaded')
      await expect(result.current.save('items', item('No'))).rejects.toThrow('not loaded')
    })
    expect(await count(other)).toBe(1)
  }, 20000)

  it('keeps both of two quick profile saves, and what another device changed', async () => {
    const a = await signedIn()
    await put(a, 'profile', 'profile', { name: 'Sam' }) // an old, partial profile
    const { result } = await open(a.id)
    expect(result.current.data.profile).toEqual({ ...DEFAULT_PROFILE, name: 'Sam' })
    await put(a, 'profile', 'profile', { name: 'Sam', currentSemester: 3 }) // not seen here yet
    await act(async () => {
      await Promise.all([result.current.saveProfile({ weightUnit: 'lb' }), result.current.saveProfile({ setupDone: true })])
    })
    const expected = { ...DEFAULT_PROFILE, name: 'Sam', currentSemester: 3, weightUnit: 'lb', setupDone: true, plansKnown: true }
    expect(await stored(a, 'profile')).toEqual(expected)
    expect(result.current.data.profile).toEqual(expected)
  })

  it('gives Plans once to someone who chose their modules before it existed', async () => {
    const a = await signedIn()
    await put(a, 'profile', 'profile', { modules: ['gym'] })
    const { result } = await open(a.id)
    expect(result.current.data.profile.modules).toEqual(['gym', 'plans'])
    await act(() => result.current.saveProfile({ modules: ['gym'] })) // switched off
    expect(result.current.data.profile.modules).toEqual(['gym'])
    expect(await stored(a, 'profile')).toMatchObject({ modules: ['gym'], plansKnown: true })
  })

  it('does not jump back while a save is still on its way', async () => {
    const a = await signedIn()
    const task = item('Old')
    await put(a, task.id, 'items', task)
    const { result } = await open(a.id)
    const post = hold('POST')
    let saving!: Promise<void>
    act(() => { saving = result.current.save('items', { ...task, title: 'New' }) })
    expect(result.current.data.items[0].title).toBe('New')
    await waitFor(() => expect(post.started).toBe(true)) // so the other device's POST is not the one held
    const other = item('Meanwhile')
    await put(a, other.id, 'items', other)
    act(() => { window.dispatchEvent(new window.Event('focus')) })
    await waitFor(() => expect(result.current.data.items).toHaveLength(2))
    expect(result.current.data.items.find(i => i.id === task.id)!.title).toBe('New')
    await act(async () => { post.release(); await saving; await new Promise(r => setTimeout(r, 300)) })
    expect(result.current.data.items.find(i => i.id === task.id)!.title).toBe('New')
  })

  it('ignores a load that began before a save and answers after it', async () => {
    const a = await signedIn()
    const task = item('Old')
    await put(a, task.id, 'items', task)
    const { result } = await open(a.id)
    await act(() => new Promise(r => setTimeout(r, 1500)))
    const get = hold('GET')
    act(() => { window.dispatchEvent(new window.Event('focus')) })
    await waitFor(() => expect(get.started).toBe(true))
    const titles: string[] = []
    await act(() => result.current.save('items', { ...task, title: 'New' }))
    titles.push(result.current.data.items[0].title)
    await act(async () => { get.release(); await new Promise(r => setTimeout(r, 300)) })
    titles.push(result.current.data.items[0].title)
    expect(titles).toEqual(['New', 'New'])
  }, 20000)

  it('removes an area with its items and their logs, including ones added elsewhere', async () => {
    const a = await signedIn()
    const area = { id: newId(), module: 'tracker', name: 'Reading', hidden: false, subject: null }
    const mine = item('Chapter 1', { module: 'tracker', areaId: area.id })
    const keep = item('Keep')
    const log = (i: Item) => ({ id: `${i.id}:2026-12-30`, itemId: i.id, date: '2026-12-30', status: 'done' })
    await put(a, area.id, 'areas', area)
    await put(a, mine.id, 'items', mine)
    await put(a, keep.id, 'items', keep)
    await put(a, log(mine).id, 'logs', log(mine))
    await put(a, log(keep).id, 'logs', log(keep))
    const { result } = await open(a.id)
    const unseen = item('Added on the phone', { module: 'tracker', areaId: area.id })
    await put(a, unseen.id, 'items', unseen)
    await put(a, log(unseen).id, 'logs', log(unseen))
    await act(() => result.current.remove('areas', area.id))
    expect(result.current.data.areas).toEqual([])
    expect((await a.db.from('records').select('id').order('id')).data!.map(r => r.id))
      .toEqual([keep.id, log(keep).id].sort())
  })

  it('forgets the cached data at sign-out', async () => {
    const a = await signedIn()
    await put(a, 'profile', 'profile', { name: 'Sam' })
    const { unmount } = await open(a.id)
    const cached = () => Object.keys(localStorage).filter(k => k.startsWith('life-tracker:'))
    expect(cached()).not.toEqual([])
    unmount()
    await app.auth.signOut()
    await waitFor(() => expect(cached()).toEqual([]))
  })
})
