// @vitest-environment node
import { asModule, mapEvent, type GoogleEvent } from './mapEvent'

const map = (event: Partial<GoogleEvent>, zone = 'Asia/Kolkata') =>
  mapEvent({ id: 'e1', summary: 'Round', ...event }, 'cal@x', 'events', zone)
const timed = (start: string, end: string) => map({ start: { dateTime: start }, end: { dateTime: end } })!
const span = (i: ReturnType<typeof timed>) => [i.date, i.endDate, i.time, i.endTime]

test('all-day end dates are exclusive in Google', () => {
  expect(map({ start: { date: '2027-01-01' }, end: { date: '2027-01-02' } }))
    .toMatchObject({ date: '2027-01-01', endDate: null, time: null, endTime: null })
  expect(map({ start: { date: '2026-12-31' }, end: { date: '2027-01-02' } }))
    .toMatchObject({ date: '2026-12-31', endDate: '2027-01-01' })
})

test('timed events move into the person’s time zone', () => {
  expect(span(timed('2026-12-30T18:30:00Z', '2026-12-30T19:30:00Z'))).toEqual(['2026-12-31', null, 0, 60])
  expect(span(timed('2026-12-30T18:30:00Z', '2026-12-30T19:30:00Z'))).toEqual(span(timed('2026-12-31T00:00:00+05:30', '2026-12-31T01:00:00+05:30')))
  expect(map({ start: { dateTime: '2026-12-30T18:30:00Z' } }, 'UTC')).toMatchObject({ date: '2026-12-30', time: 1110, endTime: null })
})

test('a contest over midnight gets an end date', () => {
  expect(span(timed('2026-12-30T23:00:00+05:30', '2026-12-31T01:00:00+05:30'))).toEqual(['2026-12-30', '2026-12-31', 1380, 60])
})

test('ending exactly at midnight does not reach the next day', () => {
  expect(span(timed('2026-12-30T23:00:00+05:30', '2026-12-31T00:00:00+05:30'))).toEqual(['2026-12-30', null, 1380, 0])
  expect(span(timed('2026-12-30T10:00:00+05:30', '2027-01-01T00:00:00+05:30'))).toEqual(['2026-12-30', '2026-12-31', 600, null])
  expect(span(timed('2026-12-30T00:00:00+05:30', '2026-12-31T00:00:00+05:30'))).toEqual(['2026-12-30', null, null, null])
})

test('cancelled events and events without a start are dropped', () => {
  expect(map({ status: 'cancelled', start: { date: '2027-01-01' } })).toBeNull()
  expect(map({})).toBeNull()
})

test('fields, untitled events and module kinds', () => {
  const item = map({ summary: '  ', start: { date: '2027-01-01' }, location: 'Hall 2', htmlLink: 'https://www.google.com/calendar/event?eid=1' })!
  expect(item).toMatchObject({
    id: 'g:cal@x:e1', title: 'Busy', source: 'google', module: 'events', kind: 'event', place: 'Hall 2',
    url: 'https://www.google.com/calendar/event?eid=1', areaId: null, repeat: null, done: false,
  })
  expect(asModule(item, 'contests')).toMatchObject({ module: 'contests', kind: 'contest' })
  expect(map({ start: { date: '2027-01-01' }, htmlLink: 'javascript:alert(1)' })!.url).toBe('')
})

test('HTML descriptions become plain text', () => {
  const note = map({
    start: { date: '2027-01-01' },
    description: '<p>Rated &amp; open<br>Join: <a href="https://cf.test">here</a></p><script>alert(1)</script><ul><li>a &lt; b</li></ul> 2 < 3 &#39;ok&#x27; &#999999999;',
  })!.note
  expect(note).toBe("Rated & open\nJoin: here\na < b\n2 < 3 'ok' &#999999999;")
})
