// Reads a document with the person's own Claude Code CLI, from the local dev server only.
// A hosted copy uses supabase/functions/read-document instead.
// The file is never logged and never kept: it goes to the CLI on stdin, and only HEIC and Word files touch disk, briefly.
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'
import { PLAN } from './plan.ts'
import { type Job, MAX_BYTES, type ReadError, Refused, sniff, TIMETABLE } from './timetable.ts'
import { WORKOUT_PLAN } from './workoutPlan.ts'
import { xlsxToText } from './xlsx.ts'

export interface ReaderOptions { command?: string; timeoutMs?: number }

// A zip is a spreadsheet or a Word file, told apart by what is inside.
async function officeToText(zip: Buffer): Promise<Buffer> {
  try {
    return await xlsxToText(zip) ?? await docxToText(zip)
  } catch {
    throw new Refused('unsupported')
  }
}

// textutil is part of macOS. A zip that is not a Word file makes it fail or say nothing.
async function docxToText(docx: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'plan-'))
  try {
    const from = join(dir, 'in.docx')
    await writeFile(from, docx, { mode: 0o600 })
    const { stdout } = await promisify(execFile)('textutil', ['-convert', 'txt', '-format', 'docx', '-stdout', from], { timeout: 30_000, maxBuffer: MAX_BYTES })
    if (!stdout.trim()) throw new Error('empty')
    return Buffer.from(stdout)
  } catch {
    throw new Refused('unsupported')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function heicToJpeg(heic: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'timetable-'))
  try {
    const from = join(dir, 'in.heic')
    const to = join(dir, 'out.jpg')
    await writeFile(from, heic, { mode: 0o600 })
    // -Z keeps a phone photo well inside what the model accepts.
    await promisify(execFile)('sips', ['-s', 'format', 'jpeg', '-Z', '2400', from, '--out', to], { timeout: 30_000 })
    return await readFile(to)
  } catch {
    throw new Refused('unsupported')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function runCli(job: Job, command: string, mediaType: string, data: Buffer, signal: AbortSignal): Promise<unknown> {
  // An empty folder, so no project instructions are loaded.
  const cwd = await mkdtemp(join(tmpdir(), 'timetable-run-'))
  try {
    // Only what the CLI needs to find its login; the dev server's own secrets stay here.
    const env = Object.fromEntries(['HOME', 'PATH', 'USER', 'CLAUDE_CONFIG_DIR'].flatMap(k => (process.env[k] ? [[k, process.env[k]]] : [])))
    const child = spawn(command, [
      '-p', '--safe-mode', '--strict-mcp-config', '--tools', '', '--no-session-persistence', '--model', 'sonnet',
      '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(job.schema),
    ], { cwd, env, signal, killSignal: 'SIGKILL', stdio: ['pipe', 'pipe', 'ignore'] })
    let out = ''
    child.stdout.setEncoding('utf8').on('data', d => { out += d })
    child.stdin.on('error', () => {}) // the child can die before reading; 'close' reports it
    child.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content: [
      mediaType === 'text/plain'
        ? { type: 'document', source: { type: 'text', media_type: mediaType, data: data.toString('utf8') } }
        : { type: mediaType === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: mediaType, data: data.toString('base64') } },
      { type: 'text', text: job.prompt() },
    ] } }) + '\n')
    await new Promise<void>((resolve, reject) => {
      child.on('error', e => reject(new Refused((e as NodeJS.ErrnoException).code === 'ENOENT' ? 'unavailable' : 'failed')))
      child.on('close', () => resolve())
    })
    const result = out.split('\n').flatMap(line => {
      try { return [JSON.parse(line)] } catch { return [] }
    }).find(e => e?.type === 'result')
    if (!result || result.is_error) {
      throw new Refused(/log ?in|authenticat|api key/i.test(String(result?.result)) ? 'unavailable' : 'failed')
    }
    return result.structured_output
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}

// Stops keeping bytes as soon as the limit is passed; the rest is drained so the reply still arrives.
function body(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= MAX_BYTES) return void chunks.push(chunk)
      chunks.length = 0
      reject(new Refused('too_large'))
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', () => reject(new Refused('failed')))
  })
}

// The address check matters: a phone on the same Wi-Fi can send any Host header it likes.
function fromThisComputer(req: IncomingMessage): boolean {
  const { host = '', origin = '' } = req.headers
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    && (origin === `http://${host}` || origin === `https://${host}`)
    && /^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? '')
}

export function handler({ command = 'claude', timeoutMs = 120_000 }: ReaderOptions = {}, job: Job = TIMETABLE) {
  let busy = false
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, value: object) => {
      if (res.destroyed) return
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    const refuse = (status: number, error: ReadError) => { req.resume(); send(status, { error }) }
    if (!fromThisComputer(req)) return refuse(403, 'unavailable')
    if (req.method !== 'POST') return refuse(405, 'failed')
    if (busy) return refuse(429, 'failed') // one read at a time
    busy = true
    const cancel = new AbortController()
    res.on('close', () => cancel.abort()) // Cancel or a closed page stops the child
    try {
      const file = await body(req)
      let type = sniff(file)
      if (!type || (!job.text && /docx|plain/.test(type))) return send(415, { error: 'unsupported' })
      const jpeg = type === 'image/heic' ? await heicToJpeg(file) : null
      const words = type === 'application/docx' ? await officeToText(file) : null
      if (words) type = 'text/plain'
      const signal = AbortSignal.any([cancel.signal, AbortSignal.timeout(timeoutMs)])
      signal.throwIfAborted()
      const out = await runCli(job, command, jpeg ? 'image/jpeg' : type, jpeg ?? words ?? file, signal)
      send(200, { ...job.checked(out), preview: jpeg ? `data:image/jpeg;base64,${jpeg.toString('base64')}` : null })
    } catch (e) {
      const error = e instanceof Refused ? e.code : 'failed'
      send(error === 'too_large' ? 413 : error === 'unavailable' ? 503 : 422, { error })
    } finally {
      busy = false
    }
  }
}

export function documentReader(): Plugin {
  return {
    name: 'document-reader',
    configureServer(server) {
      server.middlewares.use('/api/timetable', handler())
      server.middlewares.use('/api/workout-plan', handler({}, WORKOUT_PLAN))
      // A long plan takes the model longer than a timetable.
      server.middlewares.use('/api/plan', handler({ timeoutMs: 240_000 }, PLAN))
    },
  }
}
