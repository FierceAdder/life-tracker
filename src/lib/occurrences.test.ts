import { newItem, type ItemLog, type LogStatus } from '../data/types'
import { nowNext, occurrences } from './occurrences'

const cls = newItem({
  module: 'college', kind: 'class', title: 'DBMS', date: '2026-12-28',
  repeat: { days: [1, 3], until: '2027-01-06' }, time: 540, endTime: 600,
})
const contest = newItem({
  module: 'contests', kind: 'contest', title: 'Night round',
  date: '2026-12-30', endDate: '2026-12-31', time: 1380, endTime: 60,
})
const event = (patch: object) => newItem({ module: 'events', kind: 'event', title: 'Event', date: '2026-12-30', ...patch })
const log = (itemId: string, date: string, status: LogStatus): ItemLog => ({ id: `${itemId}:${date}`, itemId, date, status })
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

describe('occurrences', () => {
  it('repeats weekly from the first day until the last, ignoring endDate', () => {
    const dates = occurrences([{ ...cls, endDate: '2026-12-29' }], [], '2026-12-01', '2027-01-31').map(o => o.date)
    expect(dates).toEqual(['2026-12-28', '2026-12-30', '2027-01-04', '2027-01-06'])
  })

  it('keeps a cancelled class, with its status', () => {
    const list = occurrences([cls], [log(cls.id, '2026-12-30', 'cancelled')], '2026-12-28', '2026-12-30')
    expect(list.map(o => o.status)).toEqual([null, 'cancelled'])
  })

  it('shows an event on every day it covers, with times only on the first and last', () => {
    const trip = event({ endDate: '2027-01-01', time: 600, endTime: 900 })
    expect(occurrences([trip], [], '2026-12-01', '2027-01-31').map(o => [o.date, o.time, o.endTime])).toEqual([
      ['2026-12-30', 600, null], ['2026-12-31', null, null], ['2027-01-01', null, 900],
    ])
    expect(occurrences([trip], [], '2026-12-31', '2026-12-31')).toHaveLength(1)
  })

  it('gives a finished one-off item status done and leaves out undated items', () => {
    const items = [event({ done: true }), event({ date: null })]
    expect(occurrences(items, [], '2026-12-30', '2026-12-30').map(o => o.status)).toEqual(['done'])
  })

  it('sorts by date, then all-day first, then time', () => {
    const items = [
      event({ title: 'late', time: 900 }), event({ title: 'tomorrow', date: '2026-12-31' }),
      event({ title: 'early', time: 0 }), event({ title: 'all day' }),
    ]
    expect(occurrences(items, [], '2026-12-30', '2026-12-31').map(o => o.item.title))
      .toEqual(['all day', 'early', 'late', 'tomorrow'])
  })
})

describe('nowNext', () => {
  const titles = (r: ReturnType<typeof nowNext>) => [r.now?.item.title ?? null, r.next?.item.title ?? null]

  it('picks the running class and the one after it, skipping cancelled ones', () => {
    expect(titles(nowNext([cls], [], at('2026-12-30', '09:30')))).toEqual(['DBMS', 'DBMS'])
    const r = nowNext([cls], [log(cls.id, '2026-12-30', 'cancelled')], at('2026-12-30', '09:30'))
    expect([r.now, r.next?.date]).toEqual([null, '2027-01-04'])
  })

  it('skips done and all-day items', () => {
    const items = [event({ done: true, time: 600 }), event({})]
    expect(titles(nowNext(items, [], at('2026-12-30', '10:00')))).toEqual([null, null])
  })

  it('counts an item without an end time for 60 minutes', () => {
    const items = [event({ time: 600 })]
    expect(nowNext(items, [], at('2026-12-30', '10:59')).now).not.toBeNull()
    expect(nowNext(items, [], at('2026-12-30', '11:00')).now).toBeNull()
  })

  it('keeps a contest running past midnight', () => {
    expect(nowNext([contest], [], at('2026-12-31', '00:30')).now?.date).toBe('2026-12-30')
    expect(nowNext([contest], [], at('2026-12-31', '01:00')).now).toBeNull()
    // the same times entered without an end date
    expect(nowNext([{ ...contest, endDate: null }], [], at('2026-12-31', '00:30')).now).not.toBeNull()
  })

  it('prefers the overlapping item that started last', () => {
    const items = [event({ title: 'second', time: 630, endTime: 700 }), event({ title: 'first', time: 600, endTime: 720 })]
    expect(nowNext(items, [], at('2026-12-30', '10:45')).now?.item.title).toBe('second')
  })

  it('looks at most 7 days ahead for what is next', () => {
    const next = (date: string) => nowNext([event({ date, time: 600 })], [], at('2026-12-30', '12:00')).next
    expect(next('2027-01-06')).not.toBeNull()
    expect(next('2027-01-07')).toBeNull()
  })
})
