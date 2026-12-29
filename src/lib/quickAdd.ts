import * as chrono from 'chrono-node'
import type { Area, DateStr, ItemKind, ModuleId } from '../data/types'

const wholeWord = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'iu')
const ASSIGNMENT = wholeWord('assignments?|homeworks?|submit')
const EXAM = wholeWord('exams?|quiz(?:zes)?|midsems?|endsems?|tests?')
const CONTEST = wholeWord('contests?|codeforces|leetcode|codechef|atcoder|hackathons?')
const LAB = wholeWord('labs?')
const SOMEDAY = wholeWord('someday')

// Things chrono reads as dates that people mostly mean as words: "now", "I sat", "2 hours".
const NOT_A_DATE = /^(?:now|sat|sun|wed|(?:\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|few)\s*(?:s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?|months?|y|yrs?|years?))$/i
const DANGLING = '(?<![\\p{L}\\p{N}-])(?:on|at|by|due|from)(?![\\p{L}\\p{N}-])'
const DANGLING_BEFORE = new RegExp(`(?:${DANGLING}[\\s,:]*)+$`, 'iu')
const DANGLING_ONLY = new RegExp(`^(?:[\\s,.!]*${DANGLING})+[\\s,.!]*$`, 'iu')

const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (d: Date): DateStr => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes()

function readWhen(text: string, now: Date) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // chrono reads "from 3 Jan" as 3 am and takes the "on" of "add-on Friday". Blanking keeps positions.
  const readable = text.replace(/\bfrom(?=\s+\d)|(?<=-)(?:on|at)\b/gi, word => ' '.repeat(word.length))
  const found = chrono.en.GB.parse(readable, now, { forwardDate: true })
    .filter(r => !NOT_A_DATE.test(r.text) && ['hour', 'day', 'weekday'].some(c => r.start.isCertain(c as chrono.Component)))
  const onDay = found.find(r => r.start.isCertain('day') || r.start.isCertain('weekday'))
  const atTime = found.find(r => r.start.isCertain('hour') && (r === onDay || !r.start.isCertain('day')))
  const main = onDay ?? atTime
  if (!main) return { date: null, time: null, endTime: null, spans: [] as [number, number][] }

  // Without a time, chrono assumes noon and after noon moves "today" to next week or year.
  const start = main.start.isCertain('hour')
    ? main.start.date()
    : (chrono.en.GB.parseDate(main.text, midnight, { forwardDate: true }) ?? main.start.date())
  const time = atTime ? minutes(atTime.start.date()) : null
  const weekdayOnly = main.start.isCertain('weekday') && !main.start.isCertain('day')
  if (weekdayOnly && time !== null && localDate(start) === localDate(now) && time < minutes(now)) {
    start.setDate(start.getDate() + 7)
  }

  let endTime: number | null = null
  const spans: [number, number][] = []
  for (const r of new Set([main, atTime ?? main])) {
    const end = r.end?.date()
    // An end on another day has nowhere to go, so those words stay in the title.
    if (end && localDate(end) !== localDate(r.start.date())) continue
    if (r === atTime && end && r.end!.isCertain('hour') && minutes(end) > time!) endTime = minutes(end)
    let from = r.index
    // chrono reads "day after tomorrow" as "tomorrow".
    const dayAfter = /^tomorrow|^tmrw/i.test(r.text) && /(?:\bthe\s+)?\bday\s+after\s+$/i.exec(text.slice(0, from))
    if (dayAfter) {
      from = dayAfter.index
      if (r === main) start.setDate(start.getDate() + 1)
    }
    spans.push([from, r.index + r.text.length])
  }
  return { date: localDate(start), time, endTime, spans }
}

function removeSpans(text: string, spans: [number, number][]) {
  let title = text
  // Last first, so earlier positions stay valid.
  for (const [from, to] of spans.sort((a, b) => b[0] - a[0])) {
    const rest = title.slice(to)
    title = `${title.slice(0, from).replace(DANGLING_BEFORE, '')} ${DANGLING_ONLY.test(rest) ? '' : rest}`
  }
  return title
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,;:])/g, '$1')
    .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '')
}

const findSubject = (text: string, subjects: Area[]) =>
  subjects
    .filter(s => !s.hidden && s.name.trim())
    .sort((a, b) => b.name.length - a.name.length)
    .find(s => wholeWord(s.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(text))

/** Reads one typed line by fixed rules (no AI). Rules and examples: docs/guide/quick-add.md. */
export function parseQuickAdd(text: string, now: Date, subjects: Area[]): {
  title: string; date: DateStr | null; time: number | null; endTime: number | null
  kind: ItemKind; module: ModuleId; areaId: string | null
} {
  const { date, time, endTime, spans } = readWhen(text, now)
  const someday = SOMEDAY.exec(text)
  if (someday) spans.push([someday.index, someday.index + someday[0].length])
  const subject = findSubject(text, subjects)

  const kind: ItemKind =
    ASSIGNMENT.test(text) ? 'assignment'
    : EXAM.test(text) ? 'exam'
    : CONTEST.test(text) ? 'contest'
    : someday ? 'quest'
    : subject || (date && LAB.test(text)) ? 'assignment'
    : date ? 'event' : 'task'

  const module: ModuleId =
    subject || kind === 'assignment' || kind === 'exam' ? 'college'
    : kind === 'contest' ? 'contests'
    : kind === 'quest' ? 'quests'
    : 'events'

  return { title: removeSpans(text, spans), date, time, endTime, kind, module, areaId: subject?.id ?? null }
}
