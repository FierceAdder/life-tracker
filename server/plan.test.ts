// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checked, PLAN } from './plan'
import { handler } from './timetable'

const task = (more: object = {}) => ({ text: 'Read', note: '', part: '', fromDay: null, toDay: null, fromDate: null, toDate: null, weekdays: [], ...more })
const plan = (tasks: unknown[], more: object = {}) => ({ isPlan: true, title: 'Study', goal: null, startsMonday: false, tasks, ...more })
const when = (tasks: object[]) => checked(plan(tasks.map(task))).tasks.map(t => [t.fromDay, t.toDay, t.weekdays])

it('keeps each shape of task', () => {
  expect(when([
    { fromDay: 2, toDay: 2 }, { fromDay: 8, toDay: 14 }, { toDay: 30 }, { fromDay: 1, toDay: 30, weekdays: [1, 2, 3, 4, 5] }, {},
  ])).toEqual([[2, 2, []], [8, 14, []], [null, 30, []], [1, 30, [1, 2, 3, 4, 5]], [null, null, []]])
  expect(checked(plan([task()])).start).toBeNull()
})

it('turns dates into day numbers from the earliest one, mixed with day numbers', () => {
  const out = checked(plan([
    task({ fromDate: '2027-03-01', toDate: '2027-03-07' }), task({ fromDate: '2027-02-27', toDate: '2027-02-27' }), task({ fromDay: 4, toDay: 4 }),
  ], { goal: { text: 'Pass', target: 70, unit: '%', byDay: null, byDate: '2027-03-09' } }))
  expect(out.start).toBe('2027-02-27')
  expect(out.tasks.map(t => [t.fromDay, t.toDay])).toEqual([[3, 9], [1, 1], [4, 4]])
  expect(out.goal).toEqual({ text: 'Pass', target: 70, unit: '%', byDay: 11 })
})

it('does not trust the answer', () => {
  const out = checked(plan([
    task({ text: 'x'.repeat(999), note: 'n'.repeat(999), part: 'p'.repeat(99), fromDay: 9, toDay: 3, weekdays: [6, 6, 7, -1, 1.5, '1'] }),
    task({ fromDay: 0, toDay: 1001, fromDate: '2027-02-30', toDate: 'soon', weekdays: 'all' }),
    task({ text: '  ' }), null,
  ], { title: 't'.repeat(999), startsMonday: 'yes', goal: { text: 'g', target: -1, unit: 'u'.repeat(99), byDay: 2.5 } }))
  expect(out.tasks).toHaveLength(2)
  expect(out.tasks[0]).toMatchObject({ fromDay: 3, toDay: 9, weekdays: [6] })
  expect([out.title, out.tasks[0].text, out.tasks[0].note, out.tasks[0].part, out.goal!.unit].map(s => s.length)).toEqual([80, 200, 500, 60, 20])
  expect(out.tasks[1]).toMatchObject({ fromDay: null, toDay: null, weekdays: [] })
  expect(out).toMatchObject({ start: null, startsMonday: false, goal: { target: null, byDay: null } })
  expect(checked(plan(Array(600).fill(task()))).tasks).toHaveLength(500)
  for (const target of [Infinity, NaN, 2e9, '5']) expect(checked(plan([task()], { goal: { text: 'g', target } })).goal!.target).toBeNull()
  expect(() => checked({ ...plan([task()]), isPlan: false })).toThrow('not_plan')
  expect(() => checked(plan([]))).toThrow('not_plan')
  expect(() => checked(null)).toThrow('failed')
})

it('reads a spreadsheet through the handler and the CLI', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'plan-test-'))
  const seen = join(dir, 'seen.json')
  const cli = join(dir, 'claude')
  const answer = plan([task({ fromDay: 1, toDay: 1 })])
  writeFileSync(cli, `#!/usr/bin/env node
let stdin = ''
process.stdin.on('data', d => stdin += d).on('end', () => {
  require('fs').writeFileSync(${JSON.stringify(seen)}, stdin)
  console.log(JSON.stringify({ type: 'result', is_error: false, structured_output: ${JSON.stringify(answer)} }))
})
`)
  chmodSync(cli, 0o755)
  mkdirSync(join(dir, 'x/xl/worksheets'), { recursive: true })
  writeFileSync(join(dir, 'x/xl/workbook.xml'), '<workbook><sheets><sheet name="Plan" r:id="a"/></sheets></workbook>')
  mkdirSync(join(dir, 'x/xl/_rels'))
  writeFileSync(join(dir, 'x/xl/_rels/workbook.xml.rels'), '<Relationships><Relationship Id="a" Target="worksheets/s.xml"/></Relationships>')
  writeFileSync(join(dir, 'x/xl/worksheets/s.xml'), '<sheetData><row><c t="inlineStr"><is><t>Day 1: Read</t></is></c></row></sheetData>')
  execFileSync('zip', ['-q', '-r', join(dir, 'a.xlsx'), 'xl'], { cwd: join(dir, 'x') })

  const server = createServer(handler({ command: cli }, PLAN))
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo
  const res = await new Promise<string>((resolve, reject) => {
    const req = request({ port, method: 'POST', headers: { host: `localhost:${port}`, origin: `http://localhost:${port}` } }, r => {
      let body = ''
      r.on('data', d => body += d).on('end', () => resolve(body))
    })
    req.on('error', reject)
    req.end(readFileSync(join(dir, 'a.xlsx')))
  })
  server.close()
  expect(JSON.parse(res)).toMatchObject({ title: 'Study', start: null, preview: null, tasks: [{ text: 'Read', fromDay: 1, toDay: 1 }] })
  const [source] = JSON.parse(readFileSync(seen, 'utf8')).message.content
  expect(source.source).toMatchObject({ media_type: 'text/plain', data: '## Plan\nDay 1: Read\n\n' })
  rmSync(dir, { recursive: true, force: true })
})

it('keeps a printed goal deadline when the tasks only count days', () => {
  const task = { text: 'x', note: '', part: '', fromDay: 1, toDay: 1, fromDate: null, toDate: null, weekdays: [] }
  const goal = { text: 'Internship', target: null, unit: '', byDay: null, byDate: '2027-03-31' }
  expect(checked({ isPlan: true, title: 'T', goal, startsMonday: false, tasks: [task] }).goal!.text).toBe('Internship, by 2027-03-31')
})
