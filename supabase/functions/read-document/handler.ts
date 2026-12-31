// Reads a document with Gemini when the app is hosted. The jobs are the ones the laptop's reader uses (server/).
// Never log the file, the answer or the key: messages here are our own text and status numbers only.
import { Buffer } from 'node:buffer'
import { PLAN } from '../../../server/plan.ts'
import { type Job, MAX_BYTES, Refused, sniff, TIMETABLE } from '../../../server/timetable.ts'
import { WORKOUT_PLAN } from '../../../server/workoutPlan.ts'
import { bearer, cors, type Deps, json, need, send, serviceHeaders, userOf } from '../_shared/common.ts'

const JOBS: Record<string, Job> = { timetable: TIMETABLE, plan: PLAN, 'workout-plan': WORKOUT_PLAN }
const DAILY = 15 // reads per person
// The second is asked only when the first is busy, down or too slow. Together they stay under Supabase's 150 seconds.
const MODELS = [{ id: 'gemini-helium', ms: 85_000 }, { id: 'gemini-3.5-flash-lite', ms: 45_000 }]
const OFFICE = 'application/vnd.openxmlformats-officedocument.'

// Stops at the limit instead of holding whatever is sent.
async function bodyOf(req: Request): Promise<Buffer> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of req.body ?? []) {
    size += chunk.length
    if (size > MAX_BYTES) throw new Refused('too_large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function typeOf(file: Buffer, job: Job): string {
  const type = sniff(file)
  if (!type || (!job.text && /docx|plain/.test(type))) throw new Refused('unsupported')
  if (type !== 'application/docx') return type
  // A zip: the names of the files inside are readable without unpacking it.
  if (file.includes('xl/workbook.xml')) return `${OFFICE}spreadsheetml.sheet`
  if (file.includes('word/document.xml')) return `${OFFICE}wordprocessingml.document`
  throw new Refused('unsupported')
}

async function countRead(deps: Deps, user: string): Promise<boolean> {
  const res = await send(deps, `${need(deps, 'SUPABASE_URL')}/rest/v1/rpc/count_read`, {
    method: 'POST', headers: serviceHeaders(deps), body: JSON.stringify({ reader: user, most: DAILY }),
  })
  if (!res.ok) throw new Error(`counting answered ${res.status}`)
  return await res.json() === true
}

async function ask(deps: Deps, job: Job, type: string, file: Buffer): Promise<unknown> {
  const key = need(deps, 'GEMINI_API_KEY')
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [
      type === 'text/plain' ? { text: `<document>\n${file.toString('utf8')}\n</document>` } : { inlineData: { mimeType: type, data: file.toString('base64') } },
      { text: job.prompt() },
    ] }],
    generationConfig: {
      responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: job.schema } },
      // MEDIUM read the same things but took up to 79 seconds for a few lines.
      thinkingConfig: { thinkingLevel: 'LOW' },
    },
  })
  for (const { id, ms } of MODELS) {
    try {
      const res = await deps.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${id}:generateContent`, {
        method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(ms),
      })
      if (res.ok) {
        const parts = (await res.json()).candidates?.[0]?.content?.parts ?? []
        return JSON.parse(parts.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join(''))
      }
      console.error(`read-document: ${id} answered ${res.status}`)
    } catch (error) {
      // Only the kind: a JSON error quotes the answer.
      console.error(`read-document: ${id} failed, ${error instanceof Error ? error.name : 'unknown'}`)
    }
  }
  throw new Refused('unavailable')
}

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async req => {
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(deps) })
      const name = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? ''
      if (req.method !== 'POST' || !Object.hasOwn(JOBS, name)) return json(deps, { error: 'not_found' }, 404)
      const user = await userOf(deps, bearer(req))
      if (!user) return json(deps, { error: 'signed_out' }, 401)
      const job = JOBS[name]
      const file = await bodyOf(req)
      const type = typeOf(file, job)
      if (!await countRead(deps, user)) return json(deps, { error: 'limit' }, 429)
      return json(deps, { ...job.checked(await ask(deps, job, type, file)), preview: null })
    } catch (error) {
      if (error instanceof Refused) return json(deps, { error: error.code }, error.code === 'too_large' ? 413 : error.code === 'unavailable' ? 503 : 422)
      console.error(`read-document: ${error instanceof Error ? error.message : 'failed'}`)
      return json(deps, { error: 'unavailable' }, 502)
    }
  }
}
