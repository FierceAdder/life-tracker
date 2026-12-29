import type { Item } from '../../data/types'

// One shared array, so callers that memoise on the result do not recompute on every render.
const none: Item[] = []

export function useGoogleItems(): Item[] {
  return none
}
