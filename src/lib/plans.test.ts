import type { Plan, PlanTask } from '../data/types'
import { dayTasks, fromDraft, moveToToday, planEnd, planProgress, shiftPlan, taskKind, toggleTask } from './plans'

const today = '2026-12-30' // a Wednesday
const task = (id: string, from: string | null, to: string | null, more: Partial<PlanTask> = {}): PlanTask =>
  ({ id, text: id, note: '', part: '', from, to, weekdays: [], done: [], ...more })
const plan = (...tasks: PlanTask[]): Plan => ({ id: 'p', title: 'P', goal: '', goalId: null, start: '2026-12-28', ended: false, tasks })
const names = (p: Plan, date = today) => Object.fromEntries(Object.entries(dayTasks(p, date)).map(([k, v]) => [k, v.map((t: PlanTask) => t.id)]))

const p = plan(
  task('now', today, today), task('tomorrow', '2026-12-31', '2026-12-31'), task('missed', '2026-12-28', '2026-12-28'),
  task('long', '2026-12-28', '2027-01-10'), task('short', '2026-12-29', '2027-01-01'), task('expired', '2026-12-20', '2026-12-27'),
  task('later', '2027-01-02', '2027-01-05'), task('whenever', null, null),
  task('wed', '2026-12-28', '2027-01-10', { weekdays: [3] }), task('thu', '2026-12-28', null, { weekdays: [4] }),
)

it('sorts a day into what is planned, open, late and undated', () => {
  expect(names(p)).toEqual({ today: ['now', 'wed'], windows: ['short', 'long'], late: ['expired', 'missed'], any: ['whenever'] })
  expect(p.tasks.slice(0, 1).concat(p.tasks.slice(3, 4), p.tasks.slice(7, 9)).map(taskKind)).toEqual(['day', 'window', 'any', 'repeat'])
  expect(planEnd(p)).toBe('2027-01-10')
})

it('ticks a one-off for good and a repeating task for that day only', () => {
  const done = ['now', 'missed', 'long', 'wed'].reduce((q, id) => toggleTask(q, id, today), p)
  expect(names(done).late).toEqual(['expired', 'missed']) // still in view on the day it was ticked
  expect(names(done, '2027-01-06')).toMatchObject({ today: ['wed'], late: ['expired', 'tomorrow', 'short', 'later'].sort((a, b) => ['expired', 'tomorrow', 'short', 'later'].indexOf(a) - ['expired', 'tomorrow', 'short', 'later'].indexOf(b)), windows: [] })
  expect(done.tasks.find(t => t.id === 'wed')!.done).toEqual([today])
  expect(toggleTask(toggleTask(p, 'long', '2026-12-29'), 'long', today).tasks[3].done).toEqual([])
})

it('counts a repeating task once per planned day', () => {
  const q = plan(task('a', today, today, { done: [today] }), task('wed', '2026-12-28', '2027-01-10', { weekdays: [3], done: [today] }))
  expect(planProgress(q, today)).toEqual({ done: 2, total: 3 })
  expect(planProgress(plan(task('open', '2026-12-28', null, { weekdays: [1, 2, 3, 4] })), today)).toEqual({ done: 0, total: 3 })
})

it('moves only what is left', () => {
  const q = shiftPlan(plan(task('done', '2026-12-28', '2026-12-28', { done: ['2026-12-28'] }), task('missed', '2026-12-28', '2026-12-28'),
    task('wed', '2026-12-28', '2027-01-10', { weekdays: [3] }), task('any', null, null)), 2, today)
  expect(q.tasks.map(t => [t.from, t.to])).toEqual([['2026-12-28', '2026-12-28'], [today, today], ['2026-12-28', '2027-01-12'], [null, null]])
  expect(names(moveToToday(p, 'expired', today)).today).toEqual(['now', 'expired', 'wed'])
})

it('puts a draft on the calendar from the chosen start', () => {
  const t = (fromDay: number | null, toDay: number | null, weekdays: number[] = []) => ({ text: ' x ', note: '', part: '', fromDay, toDay, weekdays })
  const made = fromDraft({ title: 'T', goal: null, start: null, startsMonday: false, tasks: [t(1, 1), t(3, null), t(null, 7), t(1, 14, [1]), t(8, null, [1]), t(null, null), t(null, 14, [1])] }, 'id', today)
  expect(made.tasks.map(x => [taskKind(x), x.from, x.to])).toEqual([
    ['day', today, today], ['day', '2027-01-01', '2027-01-01'], ['day', '2027-01-05', '2027-01-05'],
    ['repeat', today, '2027-01-12'], ['repeat', '2027-01-06', null], ['any', null, null], ['repeat', today, '2027-01-12'],
  ])
})
