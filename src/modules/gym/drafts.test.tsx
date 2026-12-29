// With a server, the resend must compare with what the server has, not with this device's old copy.
import { renderHook, waitFor } from '@testing-library/react'
import { sampleData } from '../../data/sample'
import { StoreProvider } from '../../data/StoreContext'
import type { Store, Workout } from '../../data/types'
import { clearUnsaved, hasUnsaved, readDraft, useWorkouts } from './drafts'

const server = vi.hoisted(() => ({ row: undefined as unknown, user: 'me' }))
vi.mock('../../data/supabaseClient', () => {
  const query = { select: () => query, eq: () => query, abortSignal: () => query, maybeSingle: async () => ({ data: server.row, error: null }) }
  return { storedUser: () => ({ id: server.user }), supabase: { auth: { getSession: async () => ({ data: { session: {} } }) }, from: () => query } }
})

it('holds the sets when only the server knows the workout was finished', async () => {
  const data = sampleData('2026-12-30')
  const before: Workout = { ...data.workouts[0], id: 'w', endedAt: null, sets: [{ exerciseId: 'a', weight: 1, reps: 1, done: false }] }
  data.workouts = [before] // this device's copy is old
  server.row = { data: { ...before, endedAt: 1, sets: [] } }
  localStorage.setItem('gym-unsaved:me:w', JSON.stringify({ ...before, sets: [{ ...before.sets[0], done: true }] }))
  const save = vi.fn()
  const store = { status: 'ready', data, save } as unknown as Store
  const { result } = renderHook(useWorkouts, { wrapper: ({ children }) => <StoreProvider store={store}>{children}</StoreProvider> })
  await waitFor(() => expect(result.current.held).toHaveLength(1))
  expect(result.current.held[0].sets).toHaveLength(1)
  expect(save).not.toHaveBeenCalled()
})

it('keeps the demo away from real unsaved workouts', async () => {
  history.replaceState(null, '', '/demo/m/gym')
  vi.resetModules()
  localStorage.setItem('gym-unsaved:me:real', JSON.stringify(sampleData('2026-12-30').workouts[0]))
  const demo = await import('./drafts')
  expect(demo.readDraft('real')).toBeUndefined()
  history.replaceState(null, '', '/')
})

it('shows unsaved workouts only to the person who ticked them, and clears only theirs', () => {
  const draft = JSON.stringify(sampleData('2026-12-30').workouts[0])
  localStorage.setItem('gym-unsaved:me:x', draft)
  localStorage.setItem('gym-unsaved:other:x', draft)
  server.user = 'third'
  expect(readDraft('x')).toBeUndefined()
  server.user = 'me'
  expect(readDraft('x')).toBeDefined()
  clearUnsaved('me')
  expect(hasUnsaved('me')).toBe(false)
  expect(hasUnsaved('other')).toBe(true)
})
