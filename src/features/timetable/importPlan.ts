// What saving a checked timetable would change. Pure, so importing twice can be shown to add nothing.
import { addDays, weekday } from '../../lib/dates'
import { newId, newItem, type Area, type Data, type DateStr, type Item, type Semester } from '../../data/types'

export interface TimetableRow { subject: string; day: number; start: number; end: number; place: string; unclear: boolean; isSubject: boolean }
export interface TimetableSubject { code: string; name: string; credits: number | null }
export interface TimetableResult {
  rows: TimetableRow[]
  subjects: TimetableSubject[]
  term: { semester: number | null; start: DateStr | null; end: DateStr | null }
  preview: string | null
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '')
const same = (a: (string | undefined)[], b: (string | undefined)[]) => a.some(x => !!x && b.some(y => !!y && norm(x) === norm(y)))

// The listed subject a printed code or name stands for.
export function listed(printed: string, subjects: TimetableSubject[]): TimetableSubject | undefined {
  return subjects.find(s => same([s.code, s.name], [printed]))
}

/**
 * The semester's classes that still end on `from`, moved to end on `to`. One the person ended on another
 * day is left alone, and so is everything when either date is unset.
 */
export function movedClasses(data: Data, number: number, from: DateStr | null | undefined, to: DateStr | null): Item[] {
  if (!from || !to || from === to) return []
  const subjects = new Set(data.areas.filter(a => a.subject?.semester === number).map(a => a.id))
  return data.items
    .filter(i => i.kind === 'class' && i.source === 'user' && i.repeat?.until === from && subjects.has(i.areaId ?? ''))
    .map(i => ({ ...i, repeat: { ...i.repeat!, until: to } }))
}

export function planImport(rows: TimetableRow[], subjects: TimetableSubject[], data: Data, semester: Semester): { areas: Area[]; items: Item[]; updated: number; added: number } {
  const areas = new Map(data.areas.map(a => [a.id, a]))
  const items = new Map(data.items.map(i => [i.id, i]))
  const changedAreas = new Set<string>()
  const changed = new Set<string>()

  // A subject of another semester is a different subject: its grade and classes stay as they are.
  function area(code: string, name: string, credits: number | null): Area {
    const found = [...areas.values()].find(a =>
      a.module === 'college' && a.subject?.semester === semester.number && same([a.subject.code, a.name], [code, name]))
    if (found) {
      if (code && !found.subject!.code) {
        areas.set(found.id, { ...found, subject: { ...found.subject!, code } })
        changedAreas.add(found.id)
      }
      return areas.get(found.id)!
    }
    const made: Area = {
      id: newId(), module: 'college', name: name || code, hidden: false,
      subject: { semester: semester.number, credits: credits ?? 0, grade: null, ...(code && { code }) },
    }
    areas.set(made.id, made)
    changedAreas.add(made.id)
    return made
  }

  for (const s of subjects) if (s.code.trim() || s.name.trim()) area(s.code.trim(), s.name.trim(), s.credits)

  const until = semester.end
  const put = (item: Item) => {
    items.set(item.id, item)
    changed.add(item.id)
  }
  movedClasses(data, semester.number, data.profile.semesters.find(s => s.number === semester.number)?.end, until).forEach(put)

  const read = rows.map(r => {
    const title = r.subject.trim()
    const subject = listed(title, subjects)
    const mine = r.isSubject ? area(subject?.code.trim() ?? '', subject?.name.trim() || (subject ? '' : title), subject?.credits ?? null) : null
    return { r, title, mine }
  })
  // A row printed twice is one class. Two rooms at the same time (lab batches) are two.
  const unique = [...new Map(read.map(x =>
    [JSON.stringify([x.mine?.id ?? norm(x.title), x.r.day, x.r.start, x.r.end, x.r.place.trim()]), x])).values()]

  // Rows match only what was already saved, and each saved class day answers to one row.
  const taken = new Set<string>()
  const matched = new Map<typeof unique[number], string>()
  const match = (x: typeof unique[number], exact: boolean) => {
    const { r, title, mine } = x
    const found = data.items.find(i =>
      !taken.has(`${i.id}:${r.day}`) && i.repeat?.days.includes(r.day) && i.time === r.start && i.source === 'user' && (mine
        ? i.module === 'college' && i.kind === 'class' && i.areaId === mine.id
        : i.module === 'events' && i.kind === 'event' && same([i.title], [title])) &&
      (!exact || ((!r.place.trim() || i.place === r.place.trim()) && i.endTime === r.end)))
    if (!found) return
    taken.add(`${found.id}:${r.day}`)
    matched.set(x, found.id)
  }
  // Unchanged rows claim their class first, so a changed one cannot take it from them.
  unique.forEach(x => match(x, true))
  unique.forEach(x => { if (!matched.has(x)) match(x, false) })

  for (const x of unique) {
    const { r, title, mine } = x
    const first = addDays(semester.start!, (r.day - weekday(semester.start!) + 7) % 7)
    const found = items.get(matched.get(x) ?? '')
    const fresh = () => newItem({
      module: mine ? 'college' : 'events', kind: mine ? 'class' : 'event', areaId: mine?.id ?? null, title: mine?.name ?? title,
      date: first, time: r.start, endTime: r.end, repeat: { days: [r.day], until }, place: r.place.trim(),
    })
    if (!found) {
      put(fresh())
      continue
    }
    const place = r.place.trim() || found.place
    const differs = found.endTime !== r.end || found.place !== place
    if (found.repeat!.days.length > 1) {
      // Changing it whole would move the other days too, so this day gets its own class.
      if (!differs) continue
      put({ ...found, repeat: { ...found.repeat!, days: found.repeat!.days.filter(d => d !== r.day) } })
      put({ ...fresh(), place })
    } else if (differs || found.date !== first || found.repeat!.until !== until) {
      put({ ...found, endTime: r.end, place, date: first, repeat: { days: [r.day], until } })
    }
  }

  const existing = new Set(data.items.map(i => i.id))
  const out = [...changed].map(id => items.get(id)!)
  const added = out.filter(i => !existing.has(i.id)).length
  return { areas: [...changedAreas].map(id => areas.get(id)!), items: out, added, updated: out.length - added }
}
