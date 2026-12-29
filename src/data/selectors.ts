import { useMemo } from 'react'
import { useGoogleItems } from '../features/google/useGoogleItems'
import { useStore } from './StoreContext'
import type { Data, Item, ModuleKey } from './types'

// Switched-off modules and hidden areas are filtered out here, never deleted.
export function visibleItems(data: Data, google: Item[]): Item[] {
  const on = new Set<ModuleKey>(['tracker', ...data.profile.modules])
  const hidden = new Set(data.areas.filter(a => a.hidden).map(a => a.id))
  return [...data.items, ...google].filter(i => on.has(i.module) && !(i.areaId && hidden.has(i.areaId)))
}

export function useVisibleItems(): Item[] {
  const { data } = useStore()
  const google = useGoogleItems()
  return useMemo(() => visibleItems(data, google), [data, google])
}
