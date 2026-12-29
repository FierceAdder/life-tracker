// Turns one Google Calendar event into an app item. Also used by the browser (asModule), so no Deno APIs here.
import type { Item, ModuleId } from '../../../src/data/types.ts'

export interface GoogleEvent {
  id?: string; status?: string; summary?: string; description?: string; location?: string; htmlLink?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

const MAX_NOTE = 2000 // the result is kept in localStorage
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

// Descriptions can be HTML written by whoever sent the invite. Only text comes out.
function plainText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)\s*>/gi, '\n')
    .replace(/<\/?[a-z!][^>]*>/gi, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
      if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? all
      const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))
      return code <= 0x10ffff ? String.fromCodePoint(code) : all
    })
    .replace(/[ \t]*\n\s*/g, '\n')
    .trim()
    .slice(0, MAX_NOTE)
}

function localParts(instant: string, timeZone: string): { date: string; minutes: number } | null {
  const at = new Date(instant)
  if (Number.isNaN(at.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at)
  const get = (type: string) => parts.find(p => p.type === type)!.value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

// Calendar arithmetic on the date alone, so no time zone can shift it.
function dayBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const at = new Date(Date.UTC(y, m - 1, d - 1))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`
}

export function asModule(item: Item, module: ModuleId): Item {
  return { ...item, module, kind: module === 'contests' ? 'contest' : 'event' }
}

export function mapEvent(event: GoogleEvent, calendarId: string, module: ModuleId, timeZone: string): Item | null {
  if (event.status === 'cancelled' || !event.id) return null
  let date: string, endDate: string | null = null, time: number | null = null, endTime: number | null = null

  if (event.start?.date) {
    date = event.start.date
    const last = event.end?.date ? dayBefore(event.end.date) : date // Google's end date is exclusive
    if (last > date) endDate = last
  } else {
    const start = event.start?.dateTime ? localParts(event.start.dateTime, timeZone) : null
    if (!start) return null
    date = start.date
    time = start.minutes
    const end = event.end?.dateTime ? localParts(event.end.dateTime, timeZone) : null
    if (end) {
      let last = end.date
      endTime = end.minutes
      // Ending at midnight does not reach into that day.
      if (endTime === 0 && last > date) {
        last = dayBefore(last)
        if (last > date) endTime = null // runs to the end of its last day
        else if (time === 0) time = endTime = null // exactly one whole day
      }
      if (last > date) endDate = last
    }
  }

  return asModule({
    id: `g:${calendarId}:${event.id}`, module, areaId: null, kind: 'event', title: event.summary?.trim() || 'Busy',
    date, endDate, time, endTime, repeat: null, done: false,
    place: plainText(event.location ?? ''), note: plainText(event.description ?? ''),
    url: event.htmlLink?.startsWith('https://') ? event.htmlLink : '',
    progress: null, source: 'google',
  }, module)
}
