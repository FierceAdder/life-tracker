// @vitest-environment node
// A fake `claude` script stands in for the CLI, so arguments, environment, stdin and killing are all real.
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handler, type ReaderOptions } from './cli'
import { MAX_BYTES } from './timetable'

const dir = mkdtempSync(join(tmpdir(), 'fake-cli-'))
const seen = join(dir, 'seen.json')
const reply = join(dir, 'reply.json')
const cli = join(dir, 'claude')
// reply.json: { lines, code, hang }
writeFileSync(cli, `#!/usr/bin/env node
const fs = require('fs')
let stdin = ''
process.stdin.on('data', d => stdin += d).on('end', () => {
  fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ argv: process.argv.slice(2), env: Object.keys(process.env), cwd: process.cwd(), files: fs.readdirSync('.'), stdin, pid: process.pid }))
  const r = JSON.parse(fs.readFileSync(${JSON.stringify(reply)}))
  for (const l of r.lines) console.log(JSON.stringify(l))
  if (r.hang) setInterval(() => {}, 1000)
  else process.exitCode = r.code || 0
})
`)
chmodSync(cli, 0o755)

const read = {
  isTimetable: true,
  rows: [{ subject: 'XY11', day: 1, start: '13:45', end: '14:40', place: 'AB-12', unclear: false, isSubject: true }],
  subjects: [{ code: 'XY11', name: 'Imaginary Algebra', credits: 3 }],
  term: { semester: 3, start: '2027-01-04', end: '2027-05-07' },
}
const answer = (out: unknown, more: object = {}) => writeFileSync(reply, JSON.stringify({
  lines: [{ type: 'system' }, { type: 'result', subtype: 'success', is_error: false, structured_output: out }], ...more,
}))

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('not really')])

let server: Server
let port: number
const start = async (options: ReaderOptions = {}) => {
  server?.close()
  server = createServer(handler({ command: cli, ...options }))
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
}

function post(body: Buffer, headers: Record<string, string> = {}, method = 'POST') {
  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = request({ port, method, headers: { host: `localhost:${port}`, origin: `http://localhost:${port}`, ...headers } }, res => {
      let text = ''
      res.on('data', d => text += d).on('end', () => resolve({ status: res.statusCode!, body: JSON.parse(text) }))
    })
    req.on('error', reject)
    req.end(body)
  })
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 250 && !check(); i++) await new Promise(r => setTimeout(r, 20))
  expect(check()).toBe(true)
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true } catch { return false } }

beforeEach(async () => { rmSync(seen, { force: true }); answer(read); await start() })
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }) })

test('reads a file through the CLI and returns checked rows', async () => {
  process.env.SECRET_FOR_TEST = 'x'
  const res = await post(png)
  delete process.env.SECRET_FOR_TEST
  expect(res).toEqual({ status: 200, body: {
    rows: [{ subject: 'XY11', day: 1, start: 825, end: 880, place: 'AB-12', unclear: false, isSubject: true }],
    subjects: read.subjects, term: read.term, preview: null,
  } })
  const call = JSON.parse(readFileSync(seen, 'utf8'))
  expect(call.argv.slice(0, 5)).toEqual(['-p', '--safe-mode', '--strict-mcp-config', '--tools', ''])
  expect(call.argv).toEqual(expect.arrayContaining(['--no-session-persistence', '--model', 'sonnet', '--json-schema']))
  expect(call.env).not.toContain('SECRET_FOR_TEST')
  expect(call.files).toEqual([])
  expect(existsSync(call.cwd)).toBe(false)
  const [source] = JSON.parse(call.stdin).message.content
  expect(source).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') } })
})

test('a PDF goes in as a document', async () => {
  await post(Buffer.from('%PDF-1.7 invented'))
  const [source] = JSON.parse(JSON.parse(readFileSync(seen, 'utf8')).stdin).message.content
  expect(source.type).toBe('document')
  expect(source.source.media_type).toBe('application/pdf')
})

test('bad values from the model are blanked and marked, never guessed', async () => {
  answer({ ...read, rows: [
    { subject: 'XY11\u0007', day: 2, start: '25:00', end: '', place: 'x'.repeat(500), unclear: false, isSubject: true },
    { subject: 'XY11', day: 9, start: '09:00', end: '10:00', place: '', unclear: false, isSubject: true },
  ], subjects: [{ code: 'XY11', name: '', credits: -4 }], term: { semester: 99, start: '2027-02-30', end: 'soon' } })
  const { body } = await post(png)
  expect(body.rows).toEqual([{ subject: 'XY11', day: 2, start: -1, end: -1, place: 'x'.repeat(60), unclear: true, isSubject: true }])
  expect(body.subjects).toEqual([{ code: 'XY11', name: '', credits: null }])
  expect(body.term).toEqual({ semester: null, start: null, end: null })
})

test.each([
  ['not a timetable', () => answer({ ...read, isTimetable: false, rows: [] }), 'not_timetable'],
  ['no rows', () => answer({ ...read, rows: [] }), 'not_timetable'],
  ['no structured output', () => answer(undefined), 'failed'],
  ['signed out', () => writeFileSync(reply, JSON.stringify({ code: 1, lines: [{ type: 'result', is_error: true, result: 'Not logged in · Please run /login' }] })), 'unavailable'],
])('%s', async (_, arrange, error) => {
  arrange()
  expect((await post(png)).body).toEqual({ error })
})

test('a missing CLI is unavailable', async () => {
  await start({ command: join(dir, 'nope') })
  expect((await post(png)).body).toEqual({ error: 'unavailable' })
})

test('refuses other hosts, other origins and no origin, without running the CLI', async () => {
  const others: Record<string, string>[] = [{ host: '192.168.1.5:5173' }, { origin: 'http://evil.example' }, { origin: 'http://localhost:1' }, { origin: '' }]
  for (const headers of others) {
    expect(await post(png, headers)).toEqual({ status: 403, body: { error: 'unavailable' } })
  }
  expect((await post(png, {}, 'PUT')).status).toBe(405)
  expect(existsSync(seen)).toBe(false)
})

test('refuses files by their contents and by size', async () => {
  expect((await post(Buffer.from('GIF89a'))).body).toEqual({ error: 'unsupported' })
  expect(await post(Buffer.alloc(MAX_BYTES + 1))).toEqual({ status: 413, body: { error: 'too_large' } })
  expect(existsSync(seen)).toBe(false)
})

test('stops the CLI when the person cancels, and takes the next read', async () => {
  answer(read, { hang: true })
  const req = request({ port, method: 'POST', headers: { host: `localhost:${port}`, origin: `http://localhost:${port}` } })
  req.on('error', () => {})
  req.end(png)
  await until(() => existsSync(seen))
  expect((await post(png)).status).toBe(429)
  const { pid } = JSON.parse(readFileSync(seen, 'utf8'))
  req.destroy()
  await until(() => !alive(pid))
  answer(read)
  expect((await post(png)).status).toBe(200)
})

test('gives up after the time limit', async () => {
  answer(read, { hang: true })
  await start({ timeoutMs: 1500 })
  expect((await post(png)).body).toEqual({ error: 'failed' })
})

test.runIf(process.platform === 'darwin')('turns HEIC into a JPEG preview and leaves no file behind', async () => {
  const work = mkdtempSync(join(tmpdir(), 'heic-'))
  const bmp = Buffer.alloc(54 + 16 * 16 * 3)
  bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14)
  bmp.writeInt32LE(16, 18); bmp.writeInt32LE(16, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28)
  writeFileSync(join(work, 'a.bmp'), bmp)
  execFileSync('sips', ['-s', 'format', 'heic', join(work, 'a.bmp'), '--out', join(work, 'a.heic')], { stdio: 'ignore' })
  const heic = readFileSync(join(work, 'a.heic'))
  rmSync(work, { recursive: true })
  const left = () => readdirSync(tmpdir()).filter(f => f.startsWith('timetable-'))
  const before = left()
  const { body } = await post(heic)
  expect(body.preview).toMatch(/^data:image\/jpeg;base64,\/9j\//)
  const [source] = JSON.parse(JSON.parse(readFileSync(seen, 'utf8')).stdin).message.content
  expect(source.source.media_type).toBe('image/jpeg')
  // A broken HEIC fails cleanly.
  expect((await post(heic.subarray(0, 40))).body).toEqual({ error: 'unsupported' })
  expect(left()).toEqual(before)
})
