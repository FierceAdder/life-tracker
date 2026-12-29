import { addDays, daysBetween, formatDay, formatTime, minutesOf, toDateStr, weekday } from './dates'

it('uses the local date just after midnight in India, not the UTC one', () => {
  expect(toDateStr(new Date('2026-12-30T20:00:00Z'))).toBe('2026-12-31')
})

it('does date arithmetic across a year end', () => {
  expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  expect(daysBetween('2027-01-02', '2026-12-30')).toBe(-3)
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  expect(weekday('2026-12-28')).toBe(1)
  expect(minutesOf(new Date(2026, 11, 30, 17, 5))).toBe(1025)
})

it('formats times on a 24-hour clock', () => {
  expect(formatTime(1020)).toBe('17:00')
  expect(formatTime(5)).toBe('00:05')
})

it('names days relative to today', () => {
  const day = (d: string) => formatDay(d, '2026-12-30') // a Wednesday
  expect(day('2026-12-30')).toBe('Today')
  expect(day('2026-12-31')).toBe('Tomorrow')
  expect(day('2026-12-29')).toBe('Yesterday')
  expect(day('2027-01-01')).toBe('Friday')
  expect(day('2027-01-05')).toBe('Tuesday')
  expect(day('2027-01-06')).toBe('6 Jan 2027')
  expect(day('2026-12-14')).toBe('14 Dec')
  expect(formatDay('2027-09-14', '2027-02-01')).toBe('14 Sep')
})
