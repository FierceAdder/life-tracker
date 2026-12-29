import { daysBetween, minutesOf, toDateStr } from './dates'
import { endMinute } from './occurrences'
import type { Area, DateStr, Item, ItemLog, Semester } from '../data/types'

export interface Attendance { attended: number; percent: number | null; canMiss: number; mustAttend: number | null }

/** `target` is a percentage. canMiss and mustAttend use whole numbers only, so rounding can never flip them. */
export function attendance(heldDates: number, missed: number, target: number): Attendance {
  const attended = heldDates - missed
  // In hundredths of a percent, so a target such as 66.6 stays a whole number.
  const goal = Math.round(target * 100)
  const surplus = attended * 10000 - goal * heldDates
  return {
    attended,
    percent: heldDates ? Math.round((attended * 1000) / heldDates) / 10 : null,
    canMiss: goal > 0 ? Math.max(0, Math.floor(surplus / goal)) : 0,
    mustAttend: surplus >= 0 ? 0 : goal < 10000 ? Math.ceil(-surplus / (10000 - goal)) : null,
  }
}

// The days this class has finished on, within the semester.
function heldOn(item: Item, semester: Semester, now: Date): DateStr[] {
  if (!item.date) return []
  const today = toDateStr(now)
  const from = semester.start && semester.start > item.date ? semester.start : item.date
  let to = today
  for (const limit of [item.repeat ? item.repeat.until : item.date, semester.end]) {
    if (limit && limit < to) to = limit
  }
  const dates: DateStr[] = []
  // Noon, so that a clock change can never skip or repeat a date.
  for (const day = new Date(`${from}T12:00:00`); toDateStr(day) <= to; day.setDate(day.getDate() + 1)) {
    const date = toDateStr(day)
    if ((!item.repeat || item.repeat.days.includes(day.getDay()))
      && daysBetween(date, today) * 1440 + minutesOf(now) >= endMinute(item, date)) dates.push(date)
  }
  return dates
}

/** Every class counts as attended unless its log for that date says missed or cancelled. */
export function subjectAttendance(area: Area, items: Item[], logs: ItemLog[], semester: Semester, now: Date, target: number): Attendance {
  const status = new Map(logs.map(l => [`${l.itemId}:${l.date}`, l.status]))
  let held = 0
  let missed = 0
  for (const item of items) {
    if (area.module !== 'college' || item.areaId !== area.id || item.kind !== 'class') continue
    for (const date of heldOn(item, semester, now)) {
      const mark = status.get(`${item.id}:${date}`)
      if (mark === 'cancelled') continue
      held++
      if (mark === 'missed') missed++
    }
  }
  return attendance(held, missed, target)
}
