import type { GymPlan, Routine, SetEntry, Workout } from '../data/types'
import { sampleData } from '../data/sample'
import exercises from '../modules/gym/exercises.json'
import { bestSet, dailySets, isNewBest, lastSets, nextPlanned, plannedOn, progress, REGIONS, regionSets, startWorkout, weeklySets } from './gym'

const set = (weight: number, reps: number, done = true, exerciseId = 'squat'): SetEntry =>
  ({ exerciseId, weight, reps, done })
const workout = (id: string, date: string, sets: SetEntry[], finished = true): Workout => {
  const startedAt = new Date(`${date}T18:00:00`).getTime()
  return { id, routineId: null, name: 'Workout', date, startedAt, endedAt: finished ? startedAt + 3_600_000 : null, sets }
}
const routine: Routine = { id: 'legs', name: 'Leg day', exercises: [{ exerciseId: 'squat', sets: 3 }] }
const now = new Date('2026-12-30T01:00:00') // still 29 December in UTC

// Newest first on purpose: "most recent" must come from startedAt, not array order.
const history = [
  workout('new', '2026-12-20', [set(50, 8), set(52.5, 6), set(60, 5, false)]),
  workout('old', '2026-12-10', [set(40, 10), set(45, 9)]),
  workout('open', '2026-12-25', [set(100, 10)], false),
  workout('skipped', '2026-12-24', [set(70, 3, false)]),
]

describe('startWorkout', () => {
  it('pre-fills from the latest finished workout, repeating the last set for extra planned sets', () => {
    const w = startWorkout(routine, history, now)
    expect(w.sets).toEqual([set(50, 8, false), set(52.5, 6, false), set(52.5, 6, false)])
    expect(w).toMatchObject({ routineId: 'legs', name: 'Leg day', date: '2026-12-30', startedAt: now.getTime(), endedAt: null })
    expect(w.id).toBeTruthy()
  })

  it('pre-fills 0 and 0 with no history', () => {
    expect(startWorkout(routine, [], now).sets).toEqual([set(0, 0, false), set(0, 0, false), set(0, 0, false)])
  })

  it('gives an empty workout without a routine', () => {
    expect(startWorkout(null, history, now)).toMatchObject({ routineId: null, name: 'Workout', sets: [] })
  })
})

describe('lastSets', () => {
  it('returns the done sets of the latest finished workout with that exercise', () => {
    expect(lastSets(history, 'squat')).toEqual([set(50, 8), set(52.5, 6)])
    expect(lastSets(history, 'squat', 'new')).toEqual([set(40, 10), set(45, 9)])
    expect(lastSets(history, 'deadlift')).toEqual([])
  })
})

describe('bestSet and isNewBest', () => {
  it('prefers heavier weight, then more reps', () => {
    expect(bestSet([workout('a', '2026-12-01', [set(42.5, 10), set(45, 9), set(45, 8)])], 'squat')).toEqual(set(45, 9))
  })

  it('compares bodyweight sets by reps', () => {
    expect(bestSet([workout('a', '2026-12-01', [set(0, 8), set(0, 12), set(0, 10)])], 'squat')).toEqual(set(0, 12))
  })

  it('never counts sets that are not done, have no reps, or sit in an unfinished workout', () => {
    expect(bestSet([...history, workout('z', '2026-12-26', [set(200, 0)])], 'squat')).toEqual(set(52.5, 6))
    expect(bestSet(history, 'deadlift')).toBeNull()
  })

  it('counts only a strictly better done set as a new best', () => {
    expect(isNewBest(set(52.5, 7), history)).toBe(true)
    expect(isNewBest(set(55, 1), history)).toBe(true)
    expect(isNewBest(set(52.5, 6), history)).toBe(false)
    expect(isNewBest(set(80, 5, false), history)).toBe(false)
  })

  it('counts the first done set with reps as a new best', () => {
    expect(isNewBest(set(0, 1), [])).toBe(true)
    expect(isNewBest(set(20, 0), [])).toBe(false)
  })
})

describe('progress', () => {
  it('gives the best set per date, oldest first', () => {
    const twice = workout('evening', '2026-12-10', [set(47.5, 4)])
    expect(progress([...history, twice], 'squat')).toEqual([
      { date: '2026-12-10', weight: 47.5, reps: 4 },
      { date: '2026-12-20', weight: 52.5, reps: 6 },
    ])
  })
})

describe('exercise list', () => {
  const ids = new Set(exercises.map(e => e.id))

  it('has unique ids, only id, name and muscles, sorted by name', () => {
    expect(ids.size).toBe(exercises.length)
    expect(exercises.length).toBeGreaterThan(500)
    for (const e of exercises) expect(Object.keys(e)).toEqual(['id', 'name', 'muscles'])
    const names = exercises.map(e => e.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
  })

  it('has every exercise used by the sample data', () => {
    const { routines, workouts } = sampleData('2026-12-30')
    const used = [...routines.flatMap(r => r.exercises), ...workouts.flatMap(w => w.sets)].map(x => x.exerciseId)
    expect(used.filter(id => !ids.has(id))).toEqual([])
  })
})

it('counts ticked sets per part of the body within the days asked for', () => {
  const list = [{ id: 'squat', name: 'Squat', muscles: ['quadriceps'] }, { id: 'row', name: 'Row', muscles: ['lats', 'middle back'] }]
  const all = [
    workout('old', '2026-12-20', [set(50, 5)]),
    workout('new', '2026-12-28', [set(50, 5), set(50, 5, false), set(30, 8, true, 'row')]),
    workout('live', '2026-12-30', [set(50, 5)], false),
  ]
  const sums = regionSets(all, list, '2026-12-24', '2026-12-30')
  expect(sums).toMatchObject({ quadriceps: 2, 'upper-back': 1, chest: 0 }) // a row works two back muscles, but it is one set
})

it('has a place on the figure for every muscle in the exercise list', () => {
  const placed = new Set<string>(REGIONS.flatMap(r => r.muscles))
  expect([...new Set(exercises.flatMap(e => e.muscles))].filter(m => !placed.has(m))).toEqual([])
})

it('sums finished workouts by week, Monday first', () => {
  const all = [workout('a', '2026-12-27', [set(50, 5)]), workout('b', '2026-12-28', [set(50, 5), set(50, 5), set(50, 5, false)])]
  expect(weeklySets(all, '2026-12-30', 2)).toEqual([
    { from: '2026-12-21', sets: 1, workouts: 1 }, { from: '2026-12-28', sets: 2, workouts: 1 },
  ])
})

describe('plan', () => {
  const r = (id: string): Routine => ({ id, name: id, exercises: [] })
  const routines = ['push', 'pull', 'legs'].map(r)
  const done = (routineId: string, date: string): Workout => ({ ...workout(`${routineId}${date}`, date, []), routineId })
  const week: GymPlan = { kind: 'week', week: [null, 'push', null, 'pull', null, 'gone', null], order: [] }
  const order: GymPlan = { kind: 'order', week: [], order: ['push', 'gone', 'pull', 'legs'] }

  it('finds the next weekday workout, passing over rest, deleted routines and what is done', () => {
    const next = (workouts: Workout[], today: string) => { const n = nextPlanned(week, routines, workouts, today); return n && [n.routine.id, n.date] }
    expect(next([], '2026-12-30')).toEqual(['pull', '2026-12-30']) // a Wednesday
    expect(next([done('push', '2026-12-30')], '2026-12-30')).toEqual(['pull', '2026-12-30']) // trained something else
    expect(next([done('pull', '2026-12-30')], '2026-12-30')).toEqual(['push', '2027-01-04'])
    expect(plannedOn(week, routines, '2027-01-01')).toBe(null)
    expect(nextPlanned({ ...week, week: Array(7).fill(null) }, routines, [], '2026-12-30')).toBe(null)
  })

  it('goes round in order from the last one trained', () => {
    const next = (...workouts: Workout[]) => nextPlanned(order, routines, workouts, '2026-12-30')?.routine.id
    expect(next()).toBe('push')
    expect(next(done('push', '2026-12-28'))).toBe('pull')
    expect(next(done('push', '2026-12-26'), done('legs', '2026-12-28'), done('other', '2026-12-29'))).toBe('push')
  })

  it('starts with the planned reps when there is no last time', () => {
    const plan = { ...routine, exercises: [{ exerciseId: 'new', sets: 1, reps: '8-12' }] }
    expect(startWorkout(plan, [], now).sets[0].reps).toBe(8)
  })

  it('sums ticked sets per day, whole weeks from Monday', () => {
    const days = dailySets([workout('a', '2026-12-28', [set(1, 1), set(1, 1, false)]), workout('b', '2026-12-28', [set(1, 1)]), workout('c', '2026-12-29', [set(1, 1)], false)], '2026-12-30', 2)
    expect([days.length, days[0].date, days.filter(d => d.sets)]).toEqual([14, '2026-12-21', [{ date: '2026-12-28', sets: 2 }]])
  })
})
