// A workout not yet confirmed saved is kept on this device, so a lost signal or a closed tab loses no set.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useStore } from '../../data/StoreContext'
import { storedUser, supabase } from '../../data/supabaseClient'
import type { SetEntry, Store, Workout } from '../../data/types'

// Kept per person, so an expired sign-in loses no set and nobody else sees them. The demo shares this browser's
// storage, so it gets its own: it must never take a real unsaved workout into its sample data.
const DEMO = /^\/demo(\/|$)/.test(location.pathname)
const mine = (userId: string) => `gym-unsaved:${userId}:`
const prefix = () => (DEMO ? 'gym-demo:' : mine(storedUser()?.id ?? ''))

const unsavedKeys = (userId: string) => Object.keys(localStorage).filter(k => k.startsWith(mine(userId)))
export const hasUnsaved = (userId: string) => unsavedKeys(userId).length > 0
/** For signing out on purpose. An expired sign-in keeps them. */
export const clearUnsaved = (userId: string) => unsavedKeys(userId).forEach(k => localStorage.removeItem(k))
const HELD = 'held:'

// `base` is the server's version this copy was made from (null: never on the server), `sent` the last one sent.
type Draft = Workout & { base?: string | null; sent?: string }
/** Sets that must not be sent without asking: the server's workout was changed or deleted meanwhile. */
export type Held = { why: 'changed' | 'deleted'; w: Workout; sets: SetEntry[] }

const blocked = new Map<string, unknown>() // used only when the browser refuses to store
const running = new Map<string, Promise<void>>()
// Drafts made here and now that no failure has touched. Any other is checked against the server before it is sent.
const trusted = new Set<string>()
const listeners = new Set<() => void>()
let version = 0

const emit = () => { version++; listeners.forEach(f => f()) }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

function read<T>(key: string): T | undefined {
  const full = prefix() + key
  if (blocked.has(full)) return blocked.get(full) as T
  try {
    return JSON.parse(localStorage.getItem(full) ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

function write(key: string, value: unknown) {
  const full = prefix() + key
  try {
    localStorage.setItem(full, JSON.stringify(value))
    blocked.delete(full)
  } catch {
    blocked.set(full, value)
  }
  emit()
}

function drop(key: string) {
  const full = prefix() + key
  blocked.delete(full)
  localStorage.removeItem(full)
  emit()
}

const keys = () => {
  const start = prefix()
  return [...new Set([...blocked.keys(), ...Object.keys(localStorage)])].filter(k => k.startsWith(start)).map(k => k.slice(start.length))
}
const draftIds = () => keys().filter(k => !k.startsWith(HELD))

const plain = ({ base: _, sent: __, ...w }: Draft): Workout => w
export const readDraft = (id: string) => { const d = read<Draft>(id); return d && plain(d) }
export const readHeld = (id: string) => read<Held>(HELD + id)

// Field by field, because the database does not keep the order of keys.
const print = (w: Workout) =>
  JSON.stringify([w.name, w.date, w.startedAt, w.endedAt, w.sets.map(s => [s.exerciseId, s.weight, s.reps, s.done])])

/** Ticked sets of `from` that `inside` does not have. Equal sets are counted, not merged. */
function missing(from: SetEntry[], inside: SetEntry[]): SetEntry[] {
  const one = (s: SetEntry) => `${s.exerciseId}|${s.weight}|${s.reps}`
  const there = inside.filter(s => s.done).map(one)
  return from.filter(s => {
    if (!s.done) return false
    const at = there.indexOf(one(s))
    if (at < 0) return true
    there.splice(at, 1)
    return false
  })
}

// Each added set takes an unticked place of its exercise, or goes after its last one.
function merge(into: SetEntry[], added: SetEntry[]): SetEntry[] {
  const sets = [...into]
  for (const set of added) {
    const free = sets.findIndex(s => s.exerciseId === set.exerciseId && !s.done)
    if (free >= 0) sets[free] = set
    else {
      const last = sets.findLastIndex(s => s.exerciseId === set.exerciseId)
      sets.splice(last < 0 ? sets.length : last + 1, 0, set)
    }
  }
  return sets
}

/** The workout as the server has it now. The store's copy may be old, so ask the server when there is one. */
async function readServer(store: Store, id: string): Promise<Workout | undefined> {
  if (!(await supabase?.auth.getSession())?.data.session) return store.data.workouts.find(w => w.id === id)
  const { data, error } = await supabase!.from('records').select('data').eq('id', id).eq('kind', 'workouts')
    .abortSignal(AbortSignal.timeout(15_000)).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.data as Workout | undefined
}

function judge(d: Draft, server: Workout | undefined): 'send' | 'drop' | Held['why'] {
  if (!server) return d.base === null ? 'send' : d.sets.some(s => s.done) ? 'deleted' : 'drop'
  const now = print(server)
  if (now === print(d)) return 'drop'
  // Never reopen a finished workout by itself, even if the finishing was ours.
  const reopens = server.endedAt !== null && d.endedAt === null
  if (!reopens && (now === d.base || now === d.sent)) return 'send'
  return missing(d.sets, server.sets).length ? 'changed' : 'drop'
}

// `w` keeps every ticked set this device had, so comparing it with the server again never counts one twice.
function hold(d: Draft, server: Workout | undefined, why: Held['why']) {
  const now = plain(d)
  const before = readHeld(now.id)?.w.sets
  const w = before ? { ...now, sets: merge(before, missing(now.sets, before)) } : now
  write(HELD + w.id, { why, w, sets: missing(w.sets, server?.sets ?? []) } satisfies Held)
}

// One save at a time per workout, always of the newest version, so an older one can never land last.
function flush(store: Store, id: string): Promise<void> {
  const current = running.get(id)
  if (current) return current
  const job = (async () => {
    while (read(id)) {
      if (!trusted.has(id)) {
        const server = await readServer(store, id)
        const d = read<Draft>(id)
        if (!d) return
        const verdict = judge(d, server)
        if (verdict === 'changed' || verdict === 'deleted') hold(d, server, verdict)
        if (verdict !== 'send') return drop(id)
        trusted.add(id)
      }
      const d = read<Draft>(id)
      if (!d) return
      const sent = print(d)
      write(id, { ...d, sent })
      await store.save('workouts', plain(d))
      const next = read<Draft>(id)
      if (!next) return
      if (print(next) === sent) return drop(id)
      write(id, { ...next, base: sent })
    }
  })().catch(e => { trusted.delete(id); throw e }).finally(() => { running.delete(id); emit() })
  running.set(id, job)
  emit()
  return job
}

export const quietly = (p: Promise<void>) => { p.catch(() => {}) } // the screen shows "Not saved yet"

/** Saved workouts with this device's unsaved changes on top. Unsaved ones are sent again on load and on reconnecting. */
export function useWorkouts() {
  const store = useStore()
  const { workouts } = store.data
  const seen = useSyncExternalStore(subscribe, () => version)
  const merged = useMemo(() => {
    const byId = new Map(workouts.map(w => [w.id, w]))
    const unsaved: string[] = []
    for (const id of draftIds()) {
      const draft = readDraft(id)
      if (!draft) continue
      byId.set(id, draft)
      if (!running.has(id)) unsaved.push(id)
    }
    const held = keys().filter(k => k.startsWith(HELD)).flatMap(k => read<Held>(k) ?? [])
    return { all: [...byId.values()], unsaved, held }
  }, [workouts, seen])

  const latest = useRef(store)
  latest.current = store
  useEffect(() => {
    const resend = () => draftIds().forEach(id => quietly(flush(latest.current, id)))
    if (latest.current.status === 'ready') resend()
    window.addEventListener('online', resend)
    return () => window.removeEventListener('online', resend)
  }, [store.status])

  /** Keeps a change on this device until it is confirmed saved. */
  function keep(w: Workout) {
    const before = read<Draft>(w.id)
    const server = store.data.workouts.find(x => x.id === w.id)
    if (!before) trusted.add(w.id)
    write(w.id, { ...w, base: before ? before.base : server ? print(server) : null, sent: before?.sent })
  }

  return {
    ...merged,
    saving: (id: string) => running.has(id),
    /** Keeps the change at once; rejects if it could not be saved yet. */
    save: (w: Workout) => { keep(w); return flush(store, w.id) },
    retry: (id: string) => flush(store, id),
    revert: keep,
    async remove(id: string) {
      await running.get(id)?.catch(() => {})
      if (store.data.workouts.some(w => w.id === id)) await store.remove('workouts', id)
      drop(id)
    },
    /** Puts held sets into the server's workout, or saves the whole workout again if it is gone. */
    async addHeld(id: string) {
      await running.get(id)?.catch(() => {})
      const held = readHeld(id)
      if (!held) return
      const server = await readServer(store, id)
      await store.save('workouts', server ? { ...server, sets: merge(server.sets, missing(held.w.sets, server.sets)) } : held.w)
      drop(HELD + id)
    },
    discardHeld: (id: string) => drop(HELD + id),
  }
}
