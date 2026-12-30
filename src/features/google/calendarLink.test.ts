import { calendarId } from './calendarLink'

const id = 'abc123@group.calendar.google.com'
it.each([
  [id], [` ${id} `],
  [`https://calendar.google.com/calendar/u/0?cid=${btoa(id).replace(/=+$/, '')}`],
  [`https://calendar.google.com/calendar/embed?src=${encodeURIComponent(id)}&ctz=Asia%2FKolkata`],
  [`https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`],
  [`<iframe src="https://calendar.google.com/calendar/embed?height=600&amp;src=${encodeURIComponent(id)}"></iframe>`],
])('finds the calendar in %s', text => expect(calendarId(text)).toBe(id))

it.each(['', 'hello', 'https://example.com/calendar.ics', `https://evilgoogle.com/?src=${id}`, 'https://calendar.google.com/calendar/r', 'https://calendar.google.com/?cid=%E0%A4%A', 'a/../b@x.com'])(
  'refuses %s', text => expect(calendarId(text)).toBe(null))
