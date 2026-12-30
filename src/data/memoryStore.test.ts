import { act, renderHook } from '@testing-library/react'
import { useMemoryStore } from './memoryStore'
import { sampleData } from './sample'
import { DEFAULT_PROFILE, newItem, type Data } from './types'

const empty = (): Data => ({
  profile: structuredClone(DEFAULT_PROFILE), items: [], areas: [], logs: [], routines: [], workouts: [], plans: [],
})
const start = (data: Data = empty()) => renderHook(() => useMemoryStore(data))

it('replaces a row with the same id instead of adding a second', async () => {
  const { result } = start()
  const item = newItem({ module: 'events', kind: 'task', title: 'Buy charger' })
  await act(async () => {
    await result.current.save('items', item)
    await result.current.save('items', { ...item, title: 'Buy a charger' })
  })
  expect(result.current.data.items).toEqual([{ ...item, title: 'Buy a charger' }])
})

it('removes the logs of a removed item', async () => {
  const data = empty()
  data.items = [newItem({ id: 'a', module: 'habits', kind: 'habit', title: 'Read' }), newItem({ id: 'b', module: 'habits', kind: 'habit', title: 'Walk' })]
  data.logs = [
    { id: 'a:2026-12-30', itemId: 'a', date: '2026-12-30', status: 'done' },
    { id: 'b:2026-12-30', itemId: 'b', date: '2026-12-30', status: 'done' },
  ]
  const { result } = start(data)
  await act(() => result.current.remove('items', 'a'))
  expect(result.current.data.items.map(i => i.id)).toEqual(['b'])
  expect(result.current.data.logs.map(l => l.itemId)).toEqual(['b'])
})

it('removes the items of a removed area', async () => {
  const data = sampleData('2026-12-30')
  const habit = data.items.find(i => i.kind === 'habit')!
  const area = data.areas.find(a => a.module === 'tracker')!
  data.logs.push({ id: 'x:2026-12-30', itemId: data.items.find(i => i.areaId === area.id)!.id, date: '2026-12-30', status: 'done' })
  const logsBefore = data.logs.length
  const { result } = start(data)
  await act(() => result.current.remove('areas', area.id))
  expect(result.current.data.areas.some(a => a.id === area.id)).toBe(false)
  expect(result.current.data.items.some(i => i.areaId === area.id)).toBe(false)
  expect(result.current.data.items).toContainEqual(habit)
  expect(result.current.data.logs).toHaveLength(logsBefore - 1)
})

it('merges a profile patch and leaves the rest alone', async () => {
  const { result } = start()
  await act(() => result.current.saveProfile({ name: 'Sam' }))
  expect(result.current.data.profile).toEqual({ ...DEFAULT_PROFILE, name: 'Sam' })
  expect(result.current.status).toBe('ready')
})
