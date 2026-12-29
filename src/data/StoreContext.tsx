import { createContext, useContext, useRef, type ReactNode, type RefObject } from 'react'
import type { Data, Store } from './types'

const StoreContext = createContext<Store | null>(null)

const LatestContext = createContext<RefObject<Data> | null>(null)

export function StoreProvider({ store, children }: { store: Store; children: ReactNode }) {
  const latest = useRef(store.data)
  latest.current = store.data
  return <LatestContext value={latest}><StoreContext value={store}>{children}</StoreContext></LatestContext>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore needs a StoreProvider above it')
  return store
}

/** The data as it is now, for code that runs later (an Undo), perhaps after its component has gone. */
export function useLatestData(): RefObject<Data> {
  const latest = useContext(LatestContext)
  if (!latest) throw new Error('useLatestData needs a StoreProvider above it')
  return latest
}
