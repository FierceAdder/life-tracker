import type { DateStr } from '../data/types'

const pad = (n: number) => String(n).padStart(2, '0')

// Built from local parts: toISOString() gives yesterday in India until 05:30.
export function toDateStr(d: Date): DateStr {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function toDate(d: DateStr, addDays = 0): Date {
  const [year, month, day] = d.split('-').map(Number)
  return new Date(year, month - 1, day + addDays)
}

export function addDays(d: DateStr, n: number): DateStr {
  return toDateStr(toDate(d, n))
}

export function daysBetween(a: DateStr, b: DateStr): number {
  // Rounded so that a 23 or 25 hour day (clock changes outside India) still counts as one.
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000)
}

export function weekday(d: DateStr): number {
  return toDate(d).getDay()
}

export function minutesOf(d: Date): number {
  return d.getHours() * 60 + d.getMinutes()
}

export function formatTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}

export function formatDay(d: DateStr, today: DateStr): string {
  const diff = daysBetween(today, d)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const date = toDate(d)
  if (diff > 1 && diff <= 6) return date.toLocaleDateString('en-US', { weekday: 'long' })
  // Composed by hand: the en-GB locale writes "Sept".
  const short = `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'short' })}`
  return d.slice(0, 4) === today.slice(0, 4) ? short : `${short} ${d.slice(0, 4)}`
}
