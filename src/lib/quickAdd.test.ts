import type { Area } from '../data/types'
import { parseQuickAdd } from './quickAdd'

const subject = (id: string, name: string, hidden = false): Area => ({
  id, module: 'college', name, hidden, subject: { semester: 1, credits: 4, grade: null },
})
const subjects = [subject('dbms', 'DBMS'), subject('os', 'OS')]
const now = new Date(2026, 11, 30, 10, 0) // Wednesday
const afternoon = new Date(2026, 11, 30, 15, 0)

// sentence, title, date, time, kind, module, areaId
type Row = [string, string, string | null, number | null, string, string, string | null]

function check([text, title, date, time, kind, module, areaId]: Row, at = now) {
  expect(parseQuickAdd(text, at, subjects)).toMatchObject({ title, date, time, kind, module, areaId })
}

// Every row here is also in docs/guide/quick-add.md.
describe('the examples in the guide', () => {
  it.each<Row>([
    ['DBMS assignment Friday 5pm', 'DBMS assignment', '2027-01-01', 1020, 'assignment', 'college', 'dbms'],
    ['OS exam 5/1', 'OS exam', '2027-01-05', null, 'exam', 'college', 'os'],
    ['Codeforces round tomorrow 8pm', 'Codeforces round', '2026-12-31', 1200, 'contest', 'contests', null],
    ["Cousin's wedding 14 Feb", "Cousin's wedding", '2027-02-14', null, 'event', 'events', null],
    ['learn guitar someday', 'learn guitar', null, null, 'quest', 'quests', null],
    ['buy charger', 'buy charger', null, null, 'task', 'events', null],
    ['DBMS assignment 2 Friday', 'DBMS assignment 2', '2027-01-01', null, 'assignment', 'college', 'dbms'],
    ['Lab 3 report', 'Lab 3 report', null, null, 'task', 'events', null],
    ['Lab 3 report Friday', 'Lab 3 report', '2027-01-01', null, 'assignment', 'college', null],
    ['Chapter 5 notes', 'Chapter 5 notes', null, null, 'task', 'events', null],
    ['midsem on 12 Jan', 'midsem', '2027-01-12', null, 'exam', 'college', null],
    ['submit fee form by 5/1', 'submit fee form', '2027-01-05', null, 'assignment', 'college', null],
    ['report due on Friday', 'report', '2027-01-01', null, 'event', 'events', null],
    ['call mom at 9pm', 'call mom', '2026-12-30', 1260, 'event', 'events', null],
    ['call mom at 9am', 'call mom', '2026-12-31', 540, 'event', 'events', null],
    ['yoga Wednesday', 'yoga', '2026-12-30', null, 'event', 'events', null],
    ['standup Wednesday 11am', 'standup', '2026-12-30', 660, 'event', 'events', null],
    ['standup Wednesday 9am', 'standup', '2027-01-06', 540, 'event', 'events', null],
    ['9pm call Friday', 'call', '2027-01-01', 1260, 'event', 'events', null],
    ['exam day after tomorrow', 'exam', '2027-01-01', null, 'exam', 'college', null],
    ['finish essay in 2 days', 'finish essay', '2027-01-01', null, 'event', 'events', null],
    ['study 2 hours', 'study 2 hours', null, null, 'task', 'events', null],
    ['march with the band', 'march with the band', null, null, 'task', 'events', null],
    ['I sat the test', 'I sat the test', null, null, 'exam', 'college', null],
    ['read now', 'read now', null, null, 'task', 'events', null],
    ['gym at 6', 'gym', '2026-12-31', 360, 'event', 'events', null],
    ['Friday', '', '2027-01-01', null, 'event', 'events', null],
    ['photos of the contest', 'photos of the contest', null, null, 'contest', 'contests', null],
  ])('%s', (...row) => check(row))
})

describe('time ranges', () => {
  it.each([
    ['gym 6 to 7pm', 'gym', 1080, 1140],
    ['gym 6-7pm', 'gym', 1080, 1140],
    ['gym from 6pm to 8pm', 'gym', 1080, 1200],
  ])('%s', (text, title, time, endTime) => {
    expect(parseQuickAdd(text, now, [])).toMatchObject({ title, date: '2026-12-30', time, endTime })
  })

  it('has no end time without a range', () => {
    expect(parseQuickAdd('call at 5pm', now, []).endTime).toBeNull()
  })

  // There is no end date to fill, so the words stay in the title rather than being lost.
  it.each([
    ['fest from 3 Jan to 5 Jan', '2027-01-03', null],
    ['fest 3-5 Jan', '2027-01-03', null],
    ['party 11pm-1am', '2026-12-30', 1380],
  ])('keeps a range that ends on another day: %s', (text, date, time) => {
    expect(parseQuickAdd(text, now, [])).toMatchObject({ title: text, date, time, endTime: null })
  })
})

describe('after noon', () => {
  it.each<Row>([
    ['yoga Wednesday', 'yoga', '2026-12-30', null, 'event', 'events', null],
    ['report 30 Dec', 'report', '2026-12-30', null, 'event', 'events', null],
    ['pay rent today', 'pay rent', '2026-12-30', null, 'event', 'events', null],
    ['standup Wednesday 9am', 'standup', '2027-01-06', 540, 'event', 'events', null],
    ['9am standup Wednesday', 'standup', '2027-01-06', 540, 'event', 'events', null],
    ['call at 5pm', 'call', '2026-12-30', 1020, 'event', 'events', null],
  ])('%s', (...row) => check(row, afternoon))
})

describe('words and names', () => {
  it('matches whole words only, ignoring case', () => {
    expect(parseQuickAdd('Contest tonight', now, []).kind).toBe('contest')
    expect(parseQuickAdd('latest photos', now, subjects)).toMatchObject({ kind: 'task', areaId: null })
    expect(parseQuickAdd('os QUIZ', now, subjects)).toMatchObject({ kind: 'exam', areaId: 'os' })
  })

  it('takes a subject without a keyword as an assignment', () => {
    check(['dbms er diagram', 'dbms er diagram', null, null, 'assignment', 'college', 'dbms'])
  })

  it('prefers the longest subject name, punctuation included', () => {
    const both = [subject('m', 'Maths'), subject('d', 'Discrete Maths'), subject('c', 'C++')]
    expect(parseQuickAdd('discrete maths sheet', now, both).areaId).toBe('d')
    expect(parseQuickAdd('C++ sheet', now, both).areaId).toBe('c')
  })

  // An item filed under a hidden subject would disappear as soon as it was added.
  it('ignores hidden subjects', () => {
    expect(parseQuickAdd('DBMS notes', now, [subject('x', 'DBMS', true)]).areaId).toBeNull()
  })
})

describe('title and empty input', () => {
  it.each(['', '   '])('gives nothing for %j', text => {
    expect(parseQuickAdd(text, now, subjects)).toEqual({
      title: '', date: null, time: null, endTime: null, kind: 'task', module: 'events', areaId: null,
    })
  })

  it.each([
    ['  Submit   DBMS  Record,  due Friday ', 'Submit DBMS Record'],
    ['Friday, team lunch', 'team lunch'],
    ['demo (Friday)', 'demo'],
    ['add-on Friday', 'add-on'],
    ['call 5pm from home', 'call from home'],
    ['Friday due', ''],
  ])('tidies %j', (text, title) => {
    expect(parseQuickAdd(text, now, subjects).title).toBe(title)
  })
})

describe('bare number ranges', () => {
  it.each(['read chapter 2 to 4', 'do questions 1 to 10', 'submit lab 4 to 6', 'solve 3-5', 'novel 2 to 4', 'marks 1 to 10'])('%s is not a time', text => {
    expect(parseQuickAdd(text, now, [])).toMatchObject({ title: text, date: null, time: null, endTime: null })
  })

  it('keeps the date next to one', () => {
    expect(parseQuickAdd('read chapter 2 to 4 Friday', now, [])).toMatchObject({ title: 'read chapter 2 to 4', date: '2027-01-01', time: null })
  })

  it('is a time after "at"', () => {
    expect(parseQuickAdd('gym at 6 to 7', now, [])).toMatchObject({ title: 'gym', time: 360, endTime: 420 })
  })
})

describe('smaller cases', () => {
  it.each(['exam last monday', '24/7 support ticket'])('%s has no date', text => {
    expect(parseQuickAdd(text, now, [])).toMatchObject({ title: text, date: null, time: null })
  })

  it.each([
    ['assignment given today due Friday', 'assignment given today', '2027-01-01'],
    ['report today, submit by Friday', 'report today, submit', '2027-01-01'],
    ['exam on 24/7', 'exam', '2027-07-24'],
    ['submit before 5pm Friday', 'submit', '2027-01-01'],
    ['submit assignment till Friday', 'submit assignment', '2027-01-01'],
    ['submit until Friday', 'submit', '2027-01-01'],
  ])('%s', (text, title, date) => {
    expect(parseQuickAdd(text, now, [])).toMatchObject({ title, date })
  })

  it('matches a subject named like a common word only in capitals', () => {
    for (const name of ['IT', 'Is', 'as', 'AM', 'or', 'us', 'me']) {
      const list = [subject('x', name)]
      expect(parseQuickAdd(`finish ${name.toLowerCase()} now`, now, list).areaId).toBeNull()
      expect(parseQuickAdd(`finish ${name.toUpperCase()} sheet`, now, list).areaId).toBe('x')
    }
    expect(parseQuickAdd('os assignment friday', now, subjects).areaId).toBe('os')
  })
})

it('finds a subject by its short code as well as its name', () => {
  const ml: Area = { id: 'ml', module: 'college', name: 'Machine Learning', hidden: false, subject: { semester: 5, credits: 4, grade: null, code: 'CI53' } }
  const now = new Date(2026, 11, 30, 10)
  expect(parseQuickAdd('ci53 assignment Friday', now, [ml])).toMatchObject({ areaId: 'ml', kind: 'assignment', date: '2027-01-01' })
  expect(parseQuickAdd('machine learning exam 5/1', now, [ml])).toMatchObject({ areaId: 'ml', kind: 'exam' })
})
