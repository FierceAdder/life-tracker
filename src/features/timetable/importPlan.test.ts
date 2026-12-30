import { removeRow, saveRow } from '../../data/memoryStore'
import { DEFAULT_PROFILE, newItem, type Area, type Data, type Semester } from '../../data/types'
import { planImport, type TimetableRow, type TimetableSubject } from './importPlan'

// An invented timetable. 4 January 2027 is a Monday.
const semester: Semester = { number: 3, start: '2027-01-06', end: '2027-05-07', manual: null }
const row = (subject: string, day: number, start: number, more: Partial<TimetableRow> = {}): TimetableRow =>
  ({ subject, day, start, end: start + 55, place: 'AB-12', unclear: false, isSubject: true, ...more })
const subjects: TimetableSubject[] = [{ code: 'XY11', name: 'Imaginary Algebra', credits: 3 }]
const empty: Data = { profile: DEFAULT_PROFILE, items: [], areas: [], logs: [], routines: [], workouts: [], plans: [] }

function apply(data: Data, plan: ReturnType<typeof planImport>): Data {
  const withAreas = plan.areas.reduce((d, a) => saveRow(d, 'areas', a), data)
  return plan.items.reduce((d, i) => saveRow(d, 'items', i), withAreas)
}

test('new subjects and weekly classes, first on the first matching day of the semester', () => {
  const plan = planImport([row('XY11', 1, 540), row('XY11', 5, 540)], subjects, empty, semester)
  expect(plan.areas).toEqual([expect.objectContaining({
    module: 'college', name: 'Imaginary Algebra', subject: { semester: 3, credits: 3, grade: null, code: 'XY11' },
  })])
  expect(plan.added).toBe(2)
  expect(plan.items.map(i => [i.date, i.time, i.endTime, i.repeat, i.place, i.kind, i.areaId])).toEqual([
    ['2027-01-11', 540, 595, { days: [1], until: '2027-05-07' }, 'AB-12', 'class', plan.areas[0].id],
    ['2027-01-08', 540, 595, { days: [5], until: '2027-05-07' }, 'AB-12', 'class', plan.areas[0].id],
  ])
})

test('importing the same rows twice adds nothing the second time', () => {
  const rows = [row('XY11', 1, 540), row('Club', 2, 600, { isSubject: false })]
  const data = apply(empty, planImport(rows, subjects, empty, semester))
  expect(planImport(rows, subjects, data, semester)).toEqual({ areas: [], items: [], added: 0, updated: 0 })
})

test('a changed room updates the existing class, and a blank one keeps it', () => {
  const data = apply(empty, planImport([row('XY11', 1, 540)], subjects, empty, semester))
  const plan = planImport([row('XY11', 1, 540, { place: 'CD-4' })], subjects, data, semester)
  expect([plan.added, plan.updated, plan.areas.length]).toEqual([0, 1, 0])
  expect(plan.items[0]).toMatchObject({ id: data.items[0].id, place: 'CD-4' })
  expect(planImport([row('XY11', 1, 540, { place: '' })], subjects, data, semester).updated).toBe(0)
})

test('subjects match ignoring case and spaces, and keep their grade and credits', () => {
  const mine: Area = { id: 'a', module: 'college', name: 'imaginary  algebra', hidden: false, subject: { semester: 3, credits: 4, grade: 'A' } }
  const plan = planImport([row('xy 11', 1, 540)], subjects, { ...empty, areas: [mine] }, semester)
  expect(plan.areas).toEqual([{ ...mine, subject: { semester: 3, credits: 4, grade: 'A', code: 'XY11' } }])
  expect(plan.items[0].areaId).toBe('a')
})

test('a subject from an earlier semester is left alone', () => {
  const old: Area = { id: 'a', module: 'college', name: 'Imaginary Algebra', hidden: false, subject: { semester: 2, credits: 3, grade: 'O' } }
  const plan = planImport([row('XY11', 1, 540)], subjects, { ...empty, areas: [old] }, semester)
  expect(plan.areas[0].id).not.toBe('a')
})

test('two lab slots on different days become two classes, and a repeated row only one', () => {
  const plan = planImport([row('XY11', 1, 665), row('XY11', 3, 665), row('XY11', 3, 665)], subjects, empty, semester)
  expect([plan.added, plan.items.length, plan.areas.length]).toEqual([2, 2, 1])
})

test('a subject that is listed nowhere is named as printed; a non-credit unknown', () => {
  const plan = planImport([row('ZZ9', 1, 540)], [], empty, semester)
  expect(plan.areas[0]).toMatchObject({ name: 'ZZ9', subject: { credits: 0 } })
})

test('a ticked block that is not a subject becomes a weekly event', () => {
  const plan = planImport([row('Club meeting', 2, 825, { isSubject: false })], [], empty, semester)
  expect(plan.areas).toEqual([])
  expect(plan.items[0]).toMatchObject({ module: 'events', kind: 'event', areaId: null, title: 'Club meeting', repeat: { days: [2] } })
})

test('a class you set up on several days only changes on the day that differs', () => {
  const data = apply(empty, planImport([row('XY11', 1, 540)], subjects, empty, semester))
  const both = removeRow(data, 'items', data.items[0].id)
  both.items = [newItem({ ...data.items[0], repeat: { days: [1, 3], until: '2027-05-07' } })]
  const after = apply(both, planImport([row('XY11', 3, 540, { place: 'CD-4' })], subjects, both, semester))
  expect(after.items.map(i => [i.repeat!.days, i.place, i.date])).toEqual([[[1], 'AB-12', '2027-01-11'], [[3], 'CD-4', '2027-01-06']])
})

test('two lab batches at the same time stay two classes, also on a second import', () => {
  const rows = [row('XY11', 1, 665, { place: 'Lab 1' }), row('XY11', 1, 665, { place: 'Lab 2' })]
  const data = apply(empty, planImport(rows, subjects, empty, semester))
  expect(data.items.map(i => i.place)).toEqual(['Lab 1', 'Lab 2'])
  expect(planImport([...rows].reverse(), subjects, data, semester).items).toEqual([])
  // One batch moves rooms: only that class changes.
  const moved = planImport([row('XY11', 1, 665, { place: 'Lab 3' }), rows[0]], subjects, data, semester)
  expect(moved.items.map(i => [i.id, i.place])).toEqual([[data.items[1].id, 'Lab 3']])
})

test('a new semester end moves the classes that carried the old one, not those ended early', () => {
  const first = apply(empty, planImport([row('XY11', 1, 540), row('XY11', 3, 540)], subjects, empty, semester))
  first.profile = { ...first.profile, semesters: [semester] }
  first.items[1] = { ...first.items[1], repeat: { days: [3], until: '2027-03-01' } }
  const plan = planImport([], [], first, { ...semester, end: '2027-05-21' })
  expect(plan.items.map(i => [i.id, i.repeat!.until])).toEqual([[first.items[0].id, '2027-05-21']])
})
