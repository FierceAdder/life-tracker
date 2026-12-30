import { QueryClient, useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { removeRow, saveRow } from './memoryStore'
import { supabase } from './supabaseClient'
import { DEFAULT_PROFILE, type Data, type Profile, type Store } from './types'

type Change = (data: Data) => Data

const CACHE = 'life-tracker:data:'
const TIMEOUT = 15_000
const NOT_SAVED = 'You are offline, so nothing was saved.'

// The store has its own query client, so it needs no provider above it.
const queries = new QueryClient()
queries.mount() // without this a retry paused in a hidden tab never resumes

// One write at a time, so they reach the server in the order they were made.
let lastWrite: Promise<unknown> = Promise.resolve()

const emptyData = (): Data => ({
  profile: structuredClone(DEFAULT_PROFILE), items: [], areas: [], logs: [], routines: [], workouts: [], plans: [],
})
const withDefaults = (profile?: Partial<Profile>): Profile => ({
  ...structuredClone(DEFAULT_PROFILE), ...profile,
  // Someone who chose their modules before Plans existed gets it once; after that their choice stands.
  ...(profile?.modules && !profile.plansKnown && { modules: [...new Set([...profile.modules, 'plans' as const])] }),
})

function readCache(userId: string): Data | undefined {
  try {
    const saved: Data | null = JSON.parse(localStorage.getItem(CACHE + userId) ?? 'null')
    return saved ? { ...emptyData(), ...saved, profile: withDefaults(saved.profile) } : undefined
  } catch {
    return undefined // unreadable cache or blocked storage: load from the server
  }
}

export const hasCachedData = (userId: string) => !!readCache(userId)

queries.getQueryCache().subscribe(event => {
  if (event.type !== 'updated' || event.action.type !== 'success') return
  const key = CACHE + event.query.queryKey[1]
  try {
    localStorage.setItem(key, JSON.stringify(event.query.state.data))
  } catch {
    // Full or blocked. No cache is better than an old one.
    try { localStorage.removeItem(key) } catch { /* blocked */ }
  }
})

supabase?.auth.onAuthStateChange(event => {
  if (event !== 'SIGNED_OUT') return
  queries.clear()
  for (const key of Object.keys(localStorage)) if (key.startsWith(CACHE)) localStorage.removeItem(key)
})

async function load(db: SupabaseClient, userId: string): Promise<Data> {
  if (!navigator.onLine) throw new Error('offline')
  const data = emptyData()
  // Pages by id, not by offset, so a row deleted mid-load cannot make another one be skipped.
  const all: { id: string; kind: string; data: any; created_at: string }[] = []
  for (let after = ''; ;) {
    const { data: rows, error } = await db.from('records').select('id,kind,data,created_at').eq('user_id', userId)
      .gt('id', after).order('id').limit(1000).abortSignal(AbortSignal.timeout(TIMEOUT))
    if (error) throw error
    if (!rows.length) break
    all.push(...rows)
    after = rows[rows.length - 1].id
  }
  // In the order they were made. The sort is stable, so equal times stay in id order.
  all.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
  for (const row of all) {
    if (row.kind === 'profile') data.profile = withDefaults(row.data)
    else (data[row.kind as Exclude<keyof Data, 'profile'>] as unknown[]).push(row.data)
  }
  // Signed in as someone else, the database returns no rows, which must not pass for an empty account.
  const { data: auth } = await db.auth.getSession()
  if (auth.session?.user.id !== userId) throw new Error('Not signed in as this person')
  return data
}

const subscribeOnline = (changed: () => void) => {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

/**
 * The synced store for a signed-in person. Only call it when `supabase` is not null.
 * `signedIn` false means the sign-in cannot be refreshed right now: the saved data shows, read-only.
 */
export function useSupabaseStore(userId: string, signedIn = true): Store {
  if (!supabase) throw new Error('useSupabaseStore needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY')
  const db = supabase
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine)
  const query = useQuery({
    queryKey: ['records', userId],
    queryFn: () => load(db, userId),
    initialData: () => readCache(userId),
    initialDataUpdatedAt: 0, // cached data is shown at once and always checked
    networkMode: 'always',   // fail when offline, do not pause
    retry: 1,
    gcTime: Infinity,
    refetchInterval: q => (q.state.status === 'error' ? TIMEOUT : false),
  }, queries)

  // Changes on their way to the server. They are laid over the loaded data, so a reload that
  // arrives meanwhile cannot bring the old value back, and a failed change simply drops off.
  const [pending, setPending] = useState<{ userId: string; change: Change }[]>([])

  const actions = useMemo<Pick<Store, 'save' | 'remove' | 'saveProfile'>>(() => {
    const queryKey = ['records', userId]

    // `send` may return what the server now holds, to keep instead of `change`.
    function write(change: Change, send: () => Promise<Change | void>): Promise<void> {
      if (!navigator.onLine) return Promise.reject(new Error(NOT_SAVED))
      // Writing before the first load could overwrite what is already in the account.
      if (!queries.getQueryData(queryKey)) return Promise.reject(new Error('Your data has not loaded yet, so nothing was saved.'))
      const entry = { userId, change }
      setPending(list => [...list, entry])
      const result = lastWrite.then(async () => {
        if (!navigator.onLine) throw new Error(NOT_SAVED)
        const confirmed = (await send()) ?? change
        await queries.cancelQueries({ queryKey }) // a load begun before this write holds the old value
        queries.setQueryData<Data>(queryKey, data => data && confirmed(data))
      }).finally(() => {
        setPending(list => list.filter(e => e !== entry))
        void queries.invalidateQueries({ queryKey })
      })
      lastWrite = result.catch(() => {})
      return result
    }

    async function check(request: { abortSignal(signal: AbortSignal): PromiseLike<{ error: { message: string } | null }> }) {
      const { error } = await request.abortSignal(AbortSignal.timeout(TIMEOUT))
      if (error) throw new Error(error.message)
    }
    // The user id is sent explicitly, so a write can never land in another account.
    const upsert = (id: string, kind: string, data: unknown) =>
      check(db.from('records').upsert({ user_id: userId, id, kind, data }, { onConflict: 'user_id,id' }))

    return {
      save: (c, row) => write(data => saveRow(data, c, row), () => upsert(row.id, c, row)),
      remove: (c, id) => write(data => removeRow(data, c, id), () => check(db.rpc('remove_record', { record_kind: c, record_id: id }))),
      saveProfile: patch => write(data => ({ ...data, profile: { ...data.profile, ...patch } }), async () => {
        // Merge over what the server has now: the copy on this device may be days old.
        const { data: row, error } = await db.from('records').select('data').eq('user_id', userId).eq('id', 'profile')
          .abortSignal(AbortSignal.timeout(TIMEOUT)).maybeSingle()
        if (error) throw new Error(error.message)
        const profile = { ...withDefaults(row?.data ?? queries.getQueryData<Data>(queryKey)?.profile), ...patch, plansKnown: true }
        await upsert('profile', 'profile', profile)
        return data => ({ ...data, profile })
      }),
    }
  }, [db, userId])

  useEffect(() => {
    // Without a sign-in the server would only refuse. This runs again, and reloads, once it is back.
    if (!signedIn) return
    const refresh = () => void queries.invalidateQueries({ queryKey: ['records', userId] })
    const channel = db.channel(`records:${userId}`, { config: { private: true } })
      .on('broadcast', { event: 'change' }, refresh)
      // also on joining and rejoining, to catch what changed while not listening
      .subscribe(status => { if (status === 'SUBSCRIBED') refresh() })
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      void db.removeChannel(channel)
    }
  }, [db, userId, signedIn])

  const data = useMemo(
    () => pending.filter(e => e.userId === userId).reduce((d, e) => e.change(d), query.data ?? emptyData()),
    [query.data, pending, userId],
  )
  const status = !signedIn || !online || query.isError ? 'offline' : query.data ? 'ready' : 'loading'

  return useMemo(() => {
    const refuse = () => Promise.reject(new Error(NOT_SAVED))
    return { status, data, ...(signedIn ? actions : { save: refuse, remove: refuse, saveProfile: refuse }) }
  }, [status, data, actions, signedIn])
}
