// @vitest-environment node
import { checked } from './workoutPlan'

const x = (more: object = {}) => ({ written: 'Bench', match: 'Barbell Bench Press - Medium Grip', muscle: 'chest', sets: 3, reps: '8-12', ...more })
const plan = (exercises: unknown, more: object = {}) => ({ isPlan: true, days: [{ name: 'Push', weekdays: [1, 1, 9, 'x'], exercises, ...more }] })

it('matches the list by exact name and keeps the rest as written', () => {
  expect(checked(plan([x(), x({ written: 'Sled drag', match: 'Sled drag', muscle: 'quadriceps', sets: null, reps: '' })])).days).toEqual([{
    name: 'Push', weekdays: [1], exercises: [
      { exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', written: 'Bench', muscle: 'chest', sets: 3, reps: '8-12' },
      { exerciseId: null, written: 'Sled drag', muscle: 'quadriceps', sets: 3, reps: '' },
    ],
  }])
})

it('does not trust the answer', () => {
  const [day] = checked(plan([x({ sets: 900, muscle: 'wings', reps: 'x'.repeat(99) }), null, { match: 5 }], { name: '', weekdays: 'all' })).days
  expect(day).toMatchObject({ name: 'Workout 1', weekdays: [], exercises: [{ sets: 3, muscle: '' }] })
  expect(day.exercises).toHaveLength(1)
  expect(day.exercises[0].reps).toHaveLength(20)
  expect(() => checked({ ...plan([x()]), isPlan: false })).toThrow('not_plan')
  expect(() => checked(plan([]))).toThrow('not_plan')
  expect(() => checked(null)).toThrow('failed')
})
