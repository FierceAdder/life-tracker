import { sampleData } from './sample'
import { DEFAULT_PROFILE, newItem } from './types'

it('newItem fills every field and gives each item its own id', () => {
  const patch = { module: 'events', kind: 'task', title: 'x' } as const
  const item = newItem(patch)
  expect(item).toEqual({
    ...patch, id: item.id, areaId: null, date: null, endDate: null, time: null, endTime: null,
    repeat: null, done: false, place: '', url: '', note: '', progress: null, source: 'user',
  })
  expect(newItem(patch).id).not.toBe(item.id)
})

it('starts people with the agreed grade scale and attendance off', () => {
  expect(DEFAULT_PROFILE.gradeScale.map(g => `${g.grade}:${g.points}`).join(' '))
    .toBe('O:10 A+:9 A:8 B+:7 B:6 C:5 P:4 F:0')
  expect(DEFAULT_PROFILE.attendance).toEqual({ on: false, target: 75 })
})

it('covers every module with the agreed amounts, dated around today', () => {
  const data = sampleData('2026-12-30')
  const count = (kind: string) => data.items.filter(i => i.kind === kind).length
  expect(data.areas.filter(a => a.module === 'college')).toHaveLength(5)
  expect(data.areas.filter(a => a.module === 'tracker')).toHaveLength(1)
  expect(data.areas.filter(a => a.module === 'college').every(a => data.items.some(i => i.areaId === a.id && i.kind === 'class' && i.repeat))).toBe(true)
  expect([count('assignment'), count('exam'), count('event'), count('contest'), count('goal'), count('quest'), count('habit')])
    .toEqual([3, 2, 1, 2, 3, 2, 3])
  expect(data.workouts).toHaveLength(2)
  expect(data.profile.semesters.filter(s => s.manual)).toHaveLength(1)
  expect(data.items.find(i => i.kind === 'event')!.date).toBe('2027-01-02')
  expect(data.logs.every(l => l.id === `${l.itemId}:${l.date}` && data.items.some(i => i.id === l.itemId))).toBe(true)
})
