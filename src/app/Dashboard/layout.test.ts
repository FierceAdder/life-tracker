import { mergeLayout, nudge, resolveLayout } from './layout'

const ids = ['college', 'gym', 'goals', 'habits']
const at = (cards: { i: string }[], i: string) => cards.find(c => c.i === i)
const overlap = (l: ReturnType<typeof resolveLayout>['laptop']) =>
  l.some(a => l.some(b => a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))

it('gives every card a place by default, without overlaps', () => {
  const { laptop, phone } = resolveLayout(null, ids)
  expect(laptop.map(c => c.i).sort()).toEqual([...ids].sort())
  expect(overlap(laptop)).toBe(false)
  expect(phone).toEqual(ids.map(i => ({ i, size: 'large' })))
})

it('drops switched-off cards and appends newly switched-on ones at the bottom', () => {
  const saved = resolveLayout(null, ['college', 'gym', 'goals'])
  const next = resolveLayout(saved, ['college', 'gym', 'habits'])
  expect(at(next.laptop, 'goals')).toBeUndefined()
  expect(next.phone.map(c => c.i)).toEqual(['college', 'gym', 'habits'])
  const habits = next.laptop.find(c => c.i === 'habits')!
  for (const c of next.laptop) if (c !== habits && c.x < habits.x + habits.w && habits.x < c.x + c.w) expect(habits.y).toBeGreaterThanOrEqual(c.y + c.h)
})

it('keeps the saved place of a module switched off, saved over, and switched on again', () => {
  const saved = {
    laptop: [{ i: 'college', x: 0, y: 0, w: 6, h: 4 }, { i: 'gym', x: 6, y: 0, w: 6, h: 4 }, { i: 'goals', x: 0, y: 4, w: 12, h: 4 }],
    phone: [{ i: 'college', size: 'large' as const }, { i: 'gym', size: 'small' as const }, { i: 'goals', size: 'large' as const }],
  }
  const off = resolveLayout(saved, ['college', 'goals'])
  const merged = mergeLayout(saved, { ...off, phone: [off.phone[1], off.phone[0]] })
  expect(merged.phone.map(c => c.i)).toEqual(['goals', 'gym', 'college'])
  const back = resolveLayout(merged, ['college', 'gym', 'goals'])
  expect(at(back.laptop, 'gym')).toEqual(saved.laptop[1])
  expect(at(back.phone, 'gym')).toEqual({ i: 'gym', size: 'small' })
})

it('moves and resizes by one step, and says nothing changed at an edge', () => {
  const cards = [{ i: 'a', x: 0, y: 0, w: 4, h: 4 }, { i: 'b', x: 0, y: 4, w: 4, h: 3 }]
  expect(at(nudge(cards, 'a', 'ArrowDown', false)!, 'a')).toMatchObject({ y: 3 })
  expect(at(nudge(cards, 'b', 'ArrowUp', false)!, 'b')).toMatchObject({ y: 0 })
  expect(at(nudge(cards, 'a', 'ArrowRight', false)!, 'a')).toMatchObject({ x: 1 })
  expect(at(nudge(cards, 'a', 'ArrowRight', true)!, 'a')).toMatchObject({ w: 5 })
  expect(nudge(cards, 'a', 'ArrowLeft', false)).toBeNull()
  expect(nudge(cards, 'a', 'ArrowUp', false)).toBeNull()
  expect(nudge(cards, 'b', 'ArrowUp', true)).toBeNull() // already at the smallest height
  expect(overlap(nudge(cards, 'a', 'ArrowDown', true)!)).toBe(false)
})

it('leaves no holes: every row of the default layout is filled and level', () => {
  for (const count of [1, 2, 3, 4, 5, 8]) {
    const { laptop } = resolveLayout(null, ['college', 'contests', 'events', 'goals', 'quests', 'habits', 'gym', 'tracker:x'].slice(0, count))
    const rows = Math.max(...laptop.map(c => c.y + c.h))
    expect(laptop.reduce((n, c) => n + c.w * c.h, 0)).toBe(12 * rows)
  }
})
