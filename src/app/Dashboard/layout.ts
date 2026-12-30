// Where each card sits. Pure functions, see docs/guide/dashboard.md.
import { verticalCompactor } from 'react-grid-layout/core'
import type { LaptopCard, PhoneCard, Profile } from '../../data/types'

export const COLS = 12
export const MIN_W = 3
export const MIN_H = 3
const HEIGHTS: Record<string, number> = { college: 6, contests: 4, events: 4, goals: 6, plans: 6, quests: 3, habits: 5, gym: 8 }

export interface Layout { laptop: LaptopCard[]; phone: PhoneCard[] }

// Cards float up into free space, as the grid draws them.
const compact = (cards: LaptopCard[]): LaptopCard[] =>
  verticalCompactor.compact(cards, COLS).map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))

export function resolveLayout(saved: Profile['layout'], cardIds: string[], perRow = 3): Layout {
  const on = new Set(cardIds)
  const laptop = (saved?.laptop ?? []).filter(c => on.has(c.i))
  const phone = (saved?.phone ?? []).filter(c => on.has(c.i))
  let x = 0
  let y = Math.max(0, ...laptop.map(c => c.y + c.h))
  let row: LaptopCard[] = []
  // Every row is filled: cards in one row are as tall as the tallest, and a short last row is spread out.
  const endRow = () => {
    const h = Math.max(0, ...row.map(c => c.h))
    row.forEach((c, n) => {
      c.h = h
      if (!saved) Object.assign(c, { x: (COLS / row.length) * n, w: COLS / row.length })
    })
    y += h
    x = 0
    row = []
  }
  for (const i of cardIds) {
    if (!phone.some(c => c.i === i)) phone.push({ i, size: 'large' })
    if (laptop.some(c => c.i === i)) continue
    const card = { i, x, y, w: COLS / perRow, h: HEIGHTS[i] ?? 4 }
    laptop.push(card)
    row.push(card)
    x += card.w
    if (x === COLS) endRow()
  }
  if (row.length) endRow()
  return { laptop: compact(laptop), phone }
}

// Cards that are switched off are not in `shown`; they keep what was saved for them.
export function mergeLayout(saved: Profile['layout'], shown: Layout): Layout {
  const visible = new Set(shown.phone.map(c => c.i))
  const queue = [...shown.phone]
  const phone = (saved?.phone ?? []).map(c => (visible.has(c.i) ? queue.shift()! : c))
  return {
    laptop: [...shown.laptop, ...(saved?.laptop ?? []).filter(c => !visible.has(c.i))],
    phone: [...phone, ...queue],
  }
}

/** One keyboard step. Null when the card cannot go further that way. */
export function nudge(cards: LaptopCard[], id: string, key: string, resize: boolean): LaptopCard[] | null {
  const next = cards.map(c => ({ ...c }))
  const me = next.find(c => c.i === id)!
  const dx = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0
  const dy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0
  if (resize) {
    me.w = Math.min(Math.max(me.w + dx, MIN_W), COLS - me.x)
    me.h = Math.max(me.h + dy, MIN_H)
  } else if (dx) {
    me.x = Math.min(Math.max(me.x + dx, 0), COLS - me.w)
  } else {
    // One row would be undone by floating up, so up and down trade places with the neighbouring card.
    const other = next
      .filter(c => c.i !== id && c.x < me.x + me.w && me.x < c.x + c.w && (c.y - me.y) * dy > 0)
      .sort((a, b) => (a.y - b.y) * dy)[0]
    if (!other) return null
    if (dy < 0) me.y = other.y
    else {
      other.y = me.y
      me.y = other.y + other.h
    }
  }
  // The card being moved wins its spot: whatever it now covers goes below it.
  for (const c of next) {
    if (c !== me && c.x < me.x + me.w && me.x < c.x + c.w && c.y < me.y + me.h && me.y < c.y + c.h) c.y = me.y + me.h
  }
  const done = compact(next)
  const same = done.every(c => cards.some(o => o.i === c.i && o.x === c.x && o.y === c.y && o.w === c.w && o.h === c.h))
  return same ? null : done
}
