// Well-known ways to split a week. A starting point: every routine made from one can be edited.
import type { PlanDay } from './planRows'

const day = (name: string, weekdays: number[], list: [id: string, sets: number, reps: string][]): PlanDay =>
  ({ name, weekdays, exercises: list.map(([exerciseId, sets, reps]) => ({ exerciseId, written: '', muscle: '', sets, reps })) })

const push = (on: number[]) => day('Push', on, [
  ['Barbell_Bench_Press_-_Medium_Grip', 3, '6-10'], ['Incline_Dumbbell_Press', 3, '8-12'], ['Dumbbell_Shoulder_Press', 3, '8-12'],
  ['Side_Lateral_Raise', 3, '12-15'], ['Triceps_Pushdown', 3, '10-15']])
const pull = (on: number[]) => day('Pull', on, [
  ['Wide-Grip_Lat_Pulldown', 3, '8-12'], ['Bent_Over_Barbell_Row', 3, '6-10'], ['Seated_Cable_Rows', 3, '8-12'],
  ['Face_Pull', 3, '12-15'], ['Barbell_Curl', 3, '8-12']])
const legs = (on: number[]) => day('Legs', on, [
  ['Barbell_Squat', 3, '6-10'], ['Romanian_Deadlift', 3, '8-12'], ['Leg_Press', 3, '10-15'],
  ['Lying_Leg_Curls', 3, '10-15'], ['Standing_Calf_Raises', 3, '12-15']])
const core = (on: number[]) => day('Core', on, [
  ['Plank', 3, '45 sec'], ['Hanging_Leg_Raise', 3, '8-12'], ['Cable_Crunch', 3, '12-15'], ['Russian_Twist', 3, '20']])

export const SPLITS: { name: string; about: string; days: PlanDay[] }[] = [
  { name: 'Push, pull, legs', about: '6 days', days: [push([1, 4]), pull([2, 5]), legs([3, 6])] },
  { name: 'Push, pull, legs, core', about: '4 days', days: [push([1]), pull([2]), legs([4]), core([5])] },
  { name: 'Upper, lower', about: '4 days', days: [
    day('Upper', [1, 4], [['Barbell_Bench_Press_-_Medium_Grip', 3, '6-10'], ['Bent_Over_Barbell_Row', 3, '6-10'],
      ['Dumbbell_Shoulder_Press', 3, '8-12'], ['Wide-Grip_Lat_Pulldown', 3, '8-12'], ['Barbell_Curl', 2, '10-12'], ['Triceps_Pushdown', 2, '10-12']]),
    day('Lower', [2, 5], [['Barbell_Squat', 3, '6-10'], ['Romanian_Deadlift', 3, '8-12'], ['Leg_Press', 3, '10-15'],
      ['Lying_Leg_Curls', 3, '10-15'], ['Standing_Calf_Raises', 3, '12-15'], ['Plank', 3, '45 sec']])] },
  { name: 'Full body', about: '3 days', days: [
    day('Full body', [1, 3, 5], [['Barbell_Squat', 3, '6-10'], ['Barbell_Bench_Press_-_Medium_Grip', 3, '6-10'],
      ['Bent_Over_Barbell_Row', 3, '6-10'], ['Dumbbell_Shoulder_Press', 2, '8-12'], ['Plank', 3, '45 sec']])] },
  { name: 'One area a day', about: '5 days', days: [
    day('Chest', [1], [['Barbell_Bench_Press_-_Medium_Grip', 4, '6-10'], ['Incline_Dumbbell_Press', 3, '8-12'], ['Dumbbell_Flyes', 3, '10-15']]),
    day('Back', [2], [['Wide-Grip_Lat_Pulldown', 4, '8-12'], ['Bent_Over_Barbell_Row', 3, '6-10'], ['Seated_Cable_Rows', 3, '8-12']]),
    day('Legs', [3], [['Barbell_Squat', 4, '6-10'], ['Romanian_Deadlift', 3, '8-12'], ['Leg_Press', 3, '10-15'], ['Standing_Calf_Raises', 3, '12-15']]),
    day('Shoulders', [4], [['Dumbbell_Shoulder_Press', 4, '8-12'], ['Side_Lateral_Raise', 3, '12-15'], ['Face_Pull', 3, '12-15']]),
    day('Arms and core', [5], [['Barbell_Curl', 3, '8-12'], ['Triceps_Pushdown', 3, '10-15'], ['Hammer_Curls', 3, '10-12'], ['Plank', 3, '45 sec']])] },
]
