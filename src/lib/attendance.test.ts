import { newItem, type Area, type Item, type ItemLog, type LogStatus, type Semester } from '../data/types'
import { attendance, subjectAttendance } from './attendance'

describe('attendance', () => {
  it('says how many classes can be missed', () => {
    expect(attendance(40, 6, 75)).toEqual({ attended: 34, percent: 85, canMiss: 5, mustAttend: 0 })
  })
  it('says how many must be attended to recover', () => {
    expect(attendance(20, 8, 75)).toEqual({ attended: 12, percent: 60, canMiss: 0, mustAttend: 12 })
  })
  it('has no percentage before any class', () => {
    expect(attendance(0, 0, 75)).toEqual({ attended: 0, percent: null, canMiss: 0, mustAttend: 0 })
  })
  it('can no longer reach 100% after a miss', () => {
    expect(attendance(10, 1, 100).mustAttend).toBeNull()
    expect(attendance(10, 0, 100)).toEqual({ attended: 10, percent: 100, canMiss: 0, mustAttend: 0 })
  })
  it('does not decide from the rounded percentage', () => {
    // 1499 of 1999 = 74.987..%, shown as 75
    expect(attendance(1999, 500, 75)).toEqual({ attended: 1499, percent: 75, canMiss: 0, mustAttend: 1 })
  })
  it('is exact with a decimal target', () => {
    // 333 of 500 is exactly 66.6%
    expect(attendance(500, 167, 66.6)).toMatchObject({ canMiss: 0, mustAttend: 0 })
  })
  it('stays finite with a target of 0', () => {
    expect(attendance(10, 10, 0)).toMatchObject({ canMiss: 0, mustAttend: 0 })
  })
})

// 2026-12-07 is a Monday, 2026-12-30 a Wednesday.
const area: Area = { id: 'a', module: 'college', name: 'DBMS', hidden: false, subject: { semester: 2, credits: 4, grade: null } }
const semester: Semester = { number: 2, start: '2026-12-07', end: '2027-04-30', manual: null }
const cls = (patch: Partial<Item> = {}): Item => newItem({
  module: 'college', kind: 'class', areaId: 'a', title: 'DBMS', date: '2026-12-01',
  time: 540, endTime: 600, repeat: { days: [1, 3], until: null }, ...patch,
})
const log = (item: Item, date: string, status: LogStatus): ItemLog => ({ id: `${item.id}:${date}`, itemId: item.id, date, status })
const at = (s: string) => new Date(s) // no zone suffix: local time
const held = (items: Item[], now: string, sem = semester, logs: ItemLog[] = []) => {
  const r = subjectAttendance(area, items, logs, sem, at(now), 75)
  // percent is null only when nothing was held
  return r.percent === null ? 0 : r.attended
}

describe('subjectAttendance', () => {
  // Mondays 7, 14, 21, 28 and Wednesdays 9, 16, 23; the 30th once it ends
  it('counts from the semester start and only after the class ends', () => {
    expect(held([cls()], '2026-12-30T09:59')).toBe(7)
    expect(held([cls()], '2026-12-30T10:00')).toBe(8)
  })
  it('counts from the class start when that is later', () => {
    expect(held([cls({ date: '2026-12-21' })], '2026-12-30T12:00')).toBe(4)
  })
  it('stops at the earliest of repeat end, semester end and now', () => {
    expect(held([cls({ repeat: { days: [1, 3], until: '2026-12-16' } })], '2026-12-30T12:00')).toBe(4)
    expect(held([cls()], '2026-12-30T12:00', { ...semester, end: '2026-12-14' })).toBe(3)
  })
  it('uses the class start date when the semester has none', () => {
    // adds Wednesday the 2nd
    expect(held([cls()], '2026-12-30T12:00', { ...semester, start: null, end: null })).toBe(9)
  })
  it('counts after 60 minutes without an end time, and from the next day without either', () => {
    expect(held([cls({ endTime: null })], '2026-12-30T09:59')).toBe(7)
    expect(held([cls({ endTime: null })], '2026-12-30T10:00')).toBe(8)
    expect(held([cls({ time: null, endTime: null })], '2026-12-30T23:59')).toBe(7)
    expect(held([cls({ time: null, endTime: null })], '2026-12-31T00:00')).toBe(8)
  })
  it('counts a class running past midnight only once it ends the next day', () => {
    const late = cls({ time: 1380, endTime: 30 })
    expect(held([late], '2026-12-30T23:59')).toBe(7)
    expect(held([late], '2026-12-31T00:29')).toBe(7)
    expect(held([late], '2026-12-31T00:30')).toBe(8)
  })
  it('uses the local date just after midnight', () => {
    expect(held([cls({ time: 0, endTime: 15 })], '2026-12-28T00:30')).toBe(7)
  })
  it('counts one-off extra classes inside the semester', () => {
    const extra = (date: string) => cls({ date, repeat: null })
    expect(held([extra('2026-12-19')], '2026-12-30T12:00')).toBe(1)
    expect(held([extra('2026-12-05'), extra('2026-12-31')], '2026-12-30T12:00')).toBe(0)
  })
  it('counts two slots on one day separately', () => {
    expect(held([cls(), cls({ time: 660, endTime: 720 })], '2026-12-30T23:00')).toBe(16)
  })
  it('applies missed and cancelled logs, only on dates the class occurs', () => {
    const c = cls()
    const logs = [
      log(c, '2026-12-09', 'missed'), log(c, '2026-12-14', 'cancelled'), log(c, '2026-12-16', 'done'),
      log(c, '2026-12-15', 'missed'), log(c, '2027-01-04', 'missed'), log(cls(), '2026-12-21', 'missed'),
    ]
    // held 8 - 1 cancelled = 7, attended 6: 85.7%, floor((600 - 525) / 75) = 1
    expect(subjectAttendance(area, [c], logs, semester, at('2026-12-30T12:00'), 75))
      .toEqual({ attended: 6, percent: 85.7, canMiss: 1, mustAttend: 0 })
  })
  it('ignores other subjects, other kinds and trackers', () => {
    const items = [cls({ areaId: 'b' }), cls({ kind: 'exam' }), cls({ date: null })]
    expect(held(items, '2026-12-30T12:00')).toBe(0)
    expect(subjectAttendance({ ...area, module: 'tracker' }, [cls()], [], semester, at('2026-12-30T12:00'), 75).percent).toBeNull()
  })
})
