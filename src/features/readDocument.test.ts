// The hosted half: tests run as the dev server does, so DEV is switched off before loading the module.
const invoke = vi.fn()
vi.mock('../data/supabaseClient', () => ({ supabase: { functions: { invoke } } }))

const hosted = async () => { vi.stubEnv('DEV', false); vi.resetModules(); return import('./readDocument') }
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

test('a hosted copy asks the server function and passes on why it refused', async () => {
  const { readDocument } = await hosted()
  const file = new Blob(['x'])
  const { signal } = new AbortController()
  invoke.mockResolvedValueOnce({ data: { title: 'T' }, error: null })
  expect(await readDocument('plan', file, signal)).toEqual({ title: 'T' })
  expect(invoke).toHaveBeenCalledWith('read-document/plan', { body: file, signal })
  invoke.mockResolvedValueOnce({ data: null, error: { context: Response.json({ error: 'limit' }, { status: 429 }) } })
  expect(await readDocument('plan', file, signal)).toEqual({ error: 'limit' })
  invoke.mockResolvedValueOnce({ data: null, error: { context: new TypeError('offline') } })
  expect(await readDocument('plan', file, signal)).toEqual({ error: 'failed' })
})

test('the hosted demo cannot read, a signed-in person can, and the note names Google', async () => {
  const { canRead, readingNote } = await hosted()
  vi.stubGlobal('location', { hostname: 'x.pages.dev', pathname: '/demo/m/plans' })
  expect(canRead()).toBe(false)
  vi.stubGlobal('location', { hostname: 'x.pages.dev', pathname: '/m/plans' })
  expect(canRead()).toBe(true)
  expect(readingNote).toContain('Gemini')
})
