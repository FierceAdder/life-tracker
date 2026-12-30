import { newItem, type GoalDetail, type Item } from '../data/types'
import { byAspect, detail, forecast, fraction, reached, togo, withCount } from './goals'

const today = '2026-12-30'
const goal = (have: number, target: number, more: Partial<GoalDetail> = {}, patch: Partial<Item> = {}) => newItem({
  module: 'goals', kind: 'goal', title: 'x', progress: { have, target, unit: '' }, goal: { aspect: '', from: 0, steps: [], history: [], ...more }, ...patch,
})
const step = (done: boolean) => ({ id: String(Math.random()), text: 's', done })

it('measures counts up, counts down and steps', () => {
  expect(fraction(goal(12, 50))).toBe(.24)
  expect(fraction(goal(60, 50))).toBe(1)
  expect(fraction(goal(29, 25, { from: 33 }))).toBe(.5)
  expect([togo(goal(29, 25, { from: 33 })), togo(goal(24, 25, { from: 33 })), togo(goal(.1, .3))]).toEqual([4, 0, .2])
  expect(reached(goal(25, 25, { from: 33 }))).toBe(true)
  expect(fraction(goal(35, 25, { from: 33 }))).toBe(0)
  expect(fraction(goal(0, 0, { steps: [step(true), step(false)] }, { progress: null }))).toBe(.5)
  expect(fraction(goal(0, 0, {}, { progress: null }))).toBe(null)
})

it('reads goals made before details existed', () => {
  const old = { ...goal(3, 10), goal: undefined }
  expect(fraction(old)).toBe(.3)
  expect(withCount(old, 4, today).goal!.history).toEqual([{ date: '2026-12-29', have: 3 }, { date: today, have: 4 }])
})

it('keeps one count a day and rounds away binary noise', () => {
  const twice = withCount(withCount(goal(.1, 9), .1 + .2, today), .5, today)
  expect(twice.progress!.have).toBe(.5)
  expect(detail(twice).history).toEqual([{ date: '2026-12-29', have: .1 }, { date: today, have: .5 }])
})

it('says where the pace leads, only when there is one', () => {
  const history = [{ date: '2026-12-20', have: 0 }, { date: '2026-12-28', have: 20 }]
  expect(forecast(goal(20, 40, { history }), today)).toBe('2027-01-09')
  expect(forecast(goal(29, 25, { from: 32, history: [{ date: '2026-12-20', have: 31 }] }), today)).toBe('2027-01-19')
  expect(forecast(goal(20, 40), today)).toBe(null)
  expect(forecast(goal(0, 40, { history }), today)).toBe(null) // gone back
  expect(forecast(goal(40, 40, { history }), today)).toBe(null)
})

it('groups by part of life, unnamed last, and averages the measured ones', () => {
  const parts = byAspect([goal(1, 2), goal(1, 4, { aspect: 'Money' }), goal(3, 4, { aspect: 'Money' }), goal(0, 0, { aspect: 'Money' }, { progress: null })])
  expect(parts.map(p => [p.aspect, p.goals.length, p.share])).toEqual([['Money', 3, .5], ['', 1, .5]])
})
