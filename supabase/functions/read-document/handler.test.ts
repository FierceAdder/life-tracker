// @vitest-environment node
// The function against a stand-in for the sign-in server, the database and Gemini.
import { MAX_BYTES } from '../../../server/timetable'
import { createHandler } from './handler'

const env = { SUPABASE_URL: 'http://db.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', APP_URL: 'http://app.test', GEMINI_API_KEY: 'secret-key' }
const USER = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const plan = { isPlan: true, title: 'Study', goal: null, startsMonday: false, tasks: [{ text: 'Read', fromDay: 1, toDay: 1, weekdays: [] }] }
const answer = (value: unknown) => Response.json({ candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text: JSON.stringify(value) }] } }] })

let asked: { model: string; key: string | null; body: any }[]
let replies: (() => Response)[] // one for each time Gemini is asked
let left: number
const fetch = (async (input: string, init: RequestInit) => {
  const url = new URL(input)
  const headers = new Headers(init.headers)
  if (url.pathname === '/auth/v1/user') return headers.get('Authorization') === 'Bearer jwt' ? Response.json({ id: USER }) : new Response('{}', { status: 401 })
  if (url.pathname === '/rest/v1/rpc/count_read') {
    expect(JSON.parse(String(init.body)).reader).toBe(USER)
    return Response.json(left-- > 0)
  }
  asked.push({ model: /models\/(.+):/.exec(url.pathname)![1], key: headers.get('x-goog-api-key'), body: JSON.parse(String(init.body)) })
  return replies.shift()!()
}) as unknown as typeof globalThis.fetch

const post = async (job: string, body: BodyInit, token = 'jwt', extra: object = {}) => {
  const res = await createHandler({ env: { ...env, ...extra }, fetch })(new Request(`http://fn.test/read-document/${job}`, { method: 'POST', body, headers: { Authorization: `Bearer ${token}` } }))
  return { status: res.status, body: await res.json() }
}
let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => { asked = []; replies = [() => answer(plan)]; left = 9; logged = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => logged.mockRestore())

test('reads pasted text and returns the checked answer', async () => {
  expect(await post('plan', 'Day 1: Read')).toMatchObject({ status: 200, body: { title: 'Study', preview: null, tasks: [{ text: 'Read', fromDay: 1 }] } })
  expect(asked).toHaveLength(1)
  expect(asked[0].key).toBe('secret-key')
  expect(asked[0].body.contents[0].parts[0].text).toContain('Day 1: Read')
})

test('sends each kind of file as what it is', async () => {
  const kinds: [string, string][] = [
    ['%PDF-1.7 x', 'application/pdf'],
    ['PK\x03\x04 xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['PK\x03\x04 word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ]
  for (const [file, type] of kinds) {
    replies = [() => answer(plan)]
    await post('plan', file)
    expect(asked.at(-1)!.body.contents[0].parts[0].inlineData).toEqual({ mimeType: type, data: Buffer.from(file).toString('base64') })
  }
})

test('refuses before asking Gemini: signed out, wrong files, too large, over the daily limit', async () => {
  expect((await post('plan', 'x', 'other')).status).toBe(401)
  expect((await post('constructor', 'x')).status).toBe(404)
  expect((await post('timetable', 'plain text')).body).toEqual({ error: 'unsupported' })
  expect((await post('plan', 'PK\x03\x04 other')).body).toEqual({ error: 'unsupported' })
  expect(await post('plan', new Uint8Array(MAX_BYTES + 1))).toEqual({ status: 413, body: { error: 'too_large' } })
  left = 0
  expect(await post('plan', 'x')).toEqual({ status: 429, body: { error: 'limit' } })
  expect(asked).toEqual([])
})

test('asks the second model when the first is busy or answers nonsense', async () => {
  for (const bad of [() => new Response('', { status: 429 }), () => { throw new TypeError('down') }, () => Response.json({}), () => Response.json({ candidates: [{ content: { parts: [{ text: 'private words' }] } }] })]) {
    asked = []
    replies = [bad, () => answer(plan)]
    expect((await post('plan', 'x')).status).toBe(200)
    expect(asked.map(a => a.model)).toEqual(['gemini-helium', 'gemini-3.5-flash-lite'])
  }
  expect(JSON.stringify(logged.mock.calls)).not.toContain('private')
})

test('says so when neither answers, there is no key, or it is not a plan', async () => {
  replies = [() => new Response('', { status: 503 }), () => new Response('', { status: 503 })]
  expect(await post('plan', 'x')).toEqual({ status: 503, body: { error: 'unavailable' } })
  expect((await post('plan', 'x', 'jwt', { GEMINI_API_KEY: undefined })).body).toEqual({ error: 'unavailable' })
  replies = [() => answer({ ...plan, isPlan: false })]
  expect(await post('plan', 'x')).toEqual({ status: 422, body: { error: 'not_plan' } })
})
