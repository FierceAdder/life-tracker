import { DEFAULT_PROFILE, type Area, type Semester } from '../data/types'
import { cgpa, sgpa } from './grades'

const SCALE = DEFAULT_PROFILE.gradeScale
let n = 0
const subject = (credits: number, grade: string | null, semester = 2): Area =>
  ({ id: `s${n++}`, module: 'college', name: 'S', hidden: false, subject: { semester, credits, grade } })
const semester = (number: number, manual: Semester['manual'] = null): Semester => ({ number, start: null, end: null, manual })
const tracker: Area = { id: 't', module: 'tracker', name: 'T', hidden: false, subject: { semester: 2, credits: 9, grade: 'F' } }

const sem2 = [subject(4, 'A+'), subject(3, 'A'), subject(2, 'O')]
const semesters = [semester(1, { sgpa: 8, credits: 20 }), semester(2)]

describe('sgpa', () => {
  it('weights by credits', () => {
    expect(sgpa(sem2, SCALE)).toEqual({ value: 8.89, credits: 9, pending: 0 })
  })
  it('counts a fail as 0 points with its credits', () => {
    expect(sgpa([subject(4, 'F'), subject(4, 'O')], SCALE)).toEqual({ value: 5, credits: 8, pending: 0 })
  })
  it('leaves ungraded subjects out and counts them as pending', () => {
    expect(sgpa([subject(4, 'O'), subject(3, null)], SCALE)).toEqual({ value: 10, credits: 4, pending: 1 })
    expect(sgpa([subject(4, 'Z')], SCALE)).toEqual({ value: null, credits: 0, pending: 1 })
  })
  it('ignores non-credit subjects, graded or not', () => {
    expect(sgpa([subject(0, 'O'), subject(0, null)], SCALE)).toEqual({ value: null, credits: 0, pending: 0 })
  })
  it('ignores trackers', () => {
    expect(sgpa([tracker, subject(4, 'O')], SCALE)).toEqual({ value: 10, credits: 4, pending: 0 })
  })
})

describe('cgpa', () => {
  it('rounds a half up', () => {
    // (7.00 x 20 + 7.07 x 20) / 40 = 7.035 exactly, which floating point puts just below the half
    const manual = [semester(1, { sgpa: 7, credits: 20 }), semester(2, { sgpa: 7.07, credits: 20 })]
    expect(cgpa([], manual, SCALE).value).toBe(7.04)
  })
  it('weights semesters by credits, not a plain average of SGPAs', () => {
    expect(cgpa(sem2, semesters, SCALE)).toEqual({ value: 8.28, credits: 29, pending: 0 })
  })
  it('prefers a semester entered by hand over its subjects', () => {
    const areas = [...sem2, subject(4, 'F', 1), subject(3, null, 1)]
    expect(cgpa(areas, semesters, SCALE)).toEqual({ value: 8.28, credits: 29, pending: 0 })
  })
  it('uses unrounded semester totals', () => {
    // 65/8 = 8.125 and 29/3 = 9.666..; (65 + 29) / 11 = 8.5454..
    const areas = [subject(1, 'A+', 1), subject(7, 'A', 1), subject(2, 'O', 2), subject(1, 'A+', 2)]
    expect(cgpa(areas, [], SCALE)).toEqual({ value: 8.55, credits: 11, pending: 0 })
  })
  it('totals pending across semesters and ignores trackers', () => {
    const areas = [subject(4, 'O', 1), subject(3, null, 1), subject(3, null, 2), tracker]
    expect(cgpa(areas, [semester(1), semester(2)], SCALE)).toEqual({ value: 10, credits: 4, pending: 2 })
  })
  it('is empty with nothing to count', () => {
    expect(cgpa([], [semester(1)], SCALE)).toEqual({ value: null, credits: 0, pending: 0 })
  })
})
