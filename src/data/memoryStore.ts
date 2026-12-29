import { useMemo, useState } from 'react'
import type { Collection, Data, Store } from './types'

export function saveRow<C extends Collection>(data: Data, c: C, row: Data[C][number]): Data {
  const rows: { id: string }[] = data[c]
  const next = rows.some(r => r.id === row.id) ? rows.map(r => (r.id === row.id ? row : r)) : [...rows, row]
  return { ...data, [c]: next }
}

// The one place that knows what goes with what, so every store deletes the same rows.
export function removeRow(data: Data, c: Collection, id: string): Data {
  const rows: { id: string }[] = data[c]
  const next: Data = { ...data, [c]: rows.filter(r => r.id !== id) }
  if (c === 'areas') next.items = next.items.filter(i => i.areaId !== id)
  if (c === 'areas' || c === 'items') {
    const kept = new Set(next.items.map(i => i.id))
    const gone = new Set(data.items.filter(i => !kept.has(i.id)).map(i => i.id))
    next.logs = next.logs.filter(l => !gone.has(l.itemId))
  }
  return next
}

export function useMemoryStore(initial: Data): Store {
  const [data, setData] = useState(initial)
  const actions = useMemo<Pick<Store, 'save' | 'remove' | 'saveProfile'>>(() => ({
    async save(c, row) { setData(d => saveRow(d, c, row)) },
    async remove(c, id) { setData(d => removeRow(d, c, id)) },
    async saveProfile(patch) { setData(d => ({ ...d, profile: { ...d.profile, ...patch } })) },
  }), [])
  return useMemo(() => ({ status: 'ready', data, ...actions }), [data, actions])
}
