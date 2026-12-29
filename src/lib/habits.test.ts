import { newItem, type ItemLog } from '../data/types'
import { habitDays, streak } from './habits'

const today = '2026-12-30' // a Wednesday
const habit = newItem({ id: 'h', module: 'habits', kind: 'habit', title: 'Walk', date: '2026-12-01', repeat: { days: [1, 3, 5], until: null } })
const done = (...dates: string[]): ItemLog[] => dates.map(date => ({ id: `h:${date}`, itemId: 'h', date, status: 'done' }))

it('counts planned days in a row, skipping days off and an unfinished today', () => {
  expect(streak(habit, done('2026-12-23', '2026-12-25', '2026-12-28'), today)).toBe(3)
  expect(streak(habit, done('2026-12-28', '2026-12-30'), today)).toBe(2)
  expect(streak(habit, done('2026-12-23', '2026-12-28'), today)).toBe(1) // Friday the 25th was missed
  expect(streak(habit, [], today)).toBe(0)
})

it('sums planned and done per day', () => {
  expect(habitDays([habit], done('2026-12-28'), '2026-12-28', 3)).toEqual([
    { date: '2026-12-28', planned: 1, done: 1 }, { date: '2026-12-29', planned: 0, done: 0 }, { date: '2026-12-30', planned: 1, done: 0 },
  ])
})
