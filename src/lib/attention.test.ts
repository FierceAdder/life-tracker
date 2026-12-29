import { newItem, type Item, type ItemKind } from '../data/types'
import { attention, isUrgent } from './attention'

const now = new Date('2026-12-30T10:00:00')
const item = (kind: ItemKind, date: string | null, patch: Partial<Item> = {}) =>
  newItem({ module: 'college', kind, title: kind, date, ...patch })
const top = (...items: Item[]) => attention(items, [], now).top
const included = (i: Item) => top(i).length === 1

it('returns at most 3 and counts the rest', () => {
  const items = [1, 2, 3, 4, 5].map(n => item('assignment', `2027-01-0${n}`))
  const result = attention(items, [], now)
  expect(result.top).toEqual(items.slice(0, 3))
  expect(result.more).toBe(2)
})

it('puts overdue first, then date and time, with assignments, exams and events winning ties', () => {
  const soon = item('exam', '2026-12-30', { time: 660 })
  const late = item('assignment', '2026-12-29')
  const goal = item('goal', '2026-12-31')
  const event = item('event', '2026-12-31')
  expect(top(goal, event, soon, late)).toEqual([late, soon, event])
  const missed = item('task', '2026-12-30', { time: 540 })
  expect(top(soon, missed)).toEqual([missed, soon])
})

it('looks ahead a different distance for each kind', () => {
  const windows: [ItemKind, string, string][] = [
    ['assignment', '2027-01-06', '2027-01-07'], ['task', '2027-01-06', '2027-01-07'], ['goal', '2027-01-06', '2027-01-07'],
    ['exam', '2027-01-13', '2027-01-14'], ['event', '2027-01-06', '2027-01-07'], ['contest', '2027-01-01', '2027-01-02'],
  ]
  for (const [kind, last, past] of windows) {
    expect([kind, included(item(kind, last)), included(item(kind, past))]).toEqual([kind, true, false])
  }
})

it('leaves out quests, classes, habits, resources, repeats, undated and done items', () => {
  for (const kind of ['quest', 'class', 'habit', 'resource'] as const) expect(included(item(kind, '2026-12-29'))).toBe(false)
  expect(included(item('task', '2026-12-30', { repeat: { days: [3], until: null } }))).toBe(false)
  expect(included(item('assignment', null))).toBe(false)
  expect(included(item('assignment', '2026-12-29', { done: true }))).toBe(false)
  const logged = item('assignment', '2026-12-30')
  const log = { id: `${logged.id}:2026-12-30`, itemId: logged.id, date: '2026-12-30', status: 'done' as const }
  expect(attention([logged], [log], now).top).toEqual([])
})

it('drops events, contests and exams once they have ended', () => {
  for (const kind of ['event', 'contest', 'exam'] as const) {
    expect(included(item(kind, '2026-12-29'))).toBe(false)
    expect(included(item(kind, '2026-12-30', { time: 480 }))).toBe(false)
    expect(included(item(kind, '2026-12-30', { time: 480, endTime: 660 }))).toBe(true)
    expect(included(item(kind, '2026-12-30'))).toBe(true)
    expect(included(item(kind, '2026-12-29', { endDate: '2026-12-30', time: 480 }))).toBe(true)
    expect(included(item(kind, '2026-12-29', { time: 1380, endTime: 60 }))).toBe(false)
  }
})

it('is urgent for overdue, today and tomorrow only, and never for quests', () => {
  expect(isUrgent(item('assignment', '2026-12-01'), now)).toBe(true)
  expect(isUrgent(item('assignment', '2026-12-30'), now)).toBe(true)
  expect(isUrgent(item('exam', '2026-12-31'), now)).toBe(true)
  expect(isUrgent(item('assignment', '2027-01-01'), now)).toBe(false)
  expect(isUrgent(item('quest', '2026-12-30'), now)).toBe(false)
  expect(isUrgent(item('assignment', '2026-12-30', { done: true }), now)).toBe(false)
  expect(isUrgent(item('event', '2026-12-29'), now)).toBe(false)
})

it('sorts something already running as today, after what is actually due today', () => {
  const running = [1, 2, 3].map(() => item('event', '2026-12-01', { endDate: '2027-02-28' }))
  const due = item('assignment', '2026-12-30', { time: 660 })
  const tomorrow = item('assignment', '2026-12-31')
  expect(top(...running, tomorrow, due)).toEqual([due, running[0], running[1]])
})

it('is urgent for an event only when it starts or ends today or tomorrow', () => {
  const urgent = (date: string, patch: Partial<Item> = {}) => isUrgent(item('event', date, patch), now)
  expect(urgent('2026-12-01', { endDate: '2027-02-28' })).toBe(false)
  expect(urgent('2026-12-01', { endDate: '2026-12-31' })).toBe(true)
  expect(urgent('2026-12-01', { endDate: '2026-12-30' })).toBe(true)
  expect(urgent('2026-12-31', { endDate: '2027-02-28' })).toBe(true)
  expect(urgent('2027-01-01', { endDate: '2027-01-02' })).toBe(false)
})

it('takes the end date as the deadline of a goal, task or assignment', () => {
  for (const kind of ['goal', 'task', 'assignment'] as const) {
    const later = item(kind, '2026-12-01', { endDate: '2027-02-28' })
    expect([included(later), isUrgent(later, now)]).toEqual([false, false])
    const soon = item(kind, '2026-12-01', { endDate: '2026-12-31' })
    expect([included(soon), isUrgent(soon, now)]).toEqual([true, true])
    // the start time belongs to the first day, the end time to the deadline
    const today = item(kind, '2026-12-01', { endDate: '2026-12-30', time: 540, endTime: 660 })
    expect(top(item('exam', '2026-12-30', { time: 630 }), today)[1]).toBe(today)
  }
})
