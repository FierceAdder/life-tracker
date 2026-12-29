// What both functions need. Plain fetch only, so tests can stand in for the database, sign-in and Google.
export interface Deps { env: Record<string, string | undefined>; fetch: typeof fetch }

const GOOGLE = {
  auth: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  api: 'https://www.googleapis.com/calendar/v3',
}

/** Google's addresses. A fake server can replace them only on the local stack, where the database is at http://kong. */
export function google(deps: Deps): typeof GOOGLE {
  const fake = deps.env.GOOGLE_FAKE_BASE
  if (!fake || new URL(deps.env.SUPABASE_URL!).hostname !== 'kong' || new URL(fake).hostname !== 'host.docker.internal') return GOOGLE
  return { auth: `${fake}/auth`, token: `${fake}/token`, revoke: `${fake}/revoke`, api: `${fake}/api` }
}

export function need(deps: Deps, name: string): string {
  const value = deps.env[name]
  if (!value || value.startsWith('env(')) throw new Error(`${name} is not set`)
  return value
}

export function send(deps: Deps, url: string, init: RequestInit = {}): Promise<Response> {
  return deps.fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
}

export function cors(deps: Deps): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': new URL(need(deps, 'APP_URL')).origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }
}

export function json(deps: Deps, body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: cors(deps) })
}

/** Asks the sign-in server who this token belongs to. Never trust an id sent by the browser. */
export async function userOf(deps: Deps, token: string | null | undefined): Promise<string | null> {
  if (!token) return null
  const res = await send(deps, `${need(deps, 'SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: need(deps, 'SUPABASE_ANON_KEY'), Authorization: `Bearer ${token}` },
  })
  if (res.status >= 500) throw new Error(`sign-in server answered ${res.status}`)
  const user = res.ok ? await res.json() : null
  return typeof user?.id === 'string' && /^[\da-f-]{36}$/i.test(user.id) ? user.id : null
}

export const bearer = (req: Request) => /^Bearer (.+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]

export function serviceHeaders(deps: Deps): Record<string, string> {
  const key = need(deps, 'SUPABASE_SERVICE_ROLE_KEY')
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
}

/** google_connections through the database API, with the service key. Returns the rows touched. */
export async function connections(
  deps: Deps, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', query: Record<string, string>, body?: unknown,
): Promise<{ refresh_token: string | null }[]> {
  const res = await send(deps, `${need(deps, 'SUPABASE_URL')}/rest/v1/google_connections?${new URLSearchParams(query)}`, {
    method,
    headers: {
      ...serviceHeaders(deps),
      Prefer: method === 'POST' ? 'resolution=merge-duplicates,return=representation' : 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`database answered ${res.status}`)
  return res.json()
}

/** False when Google could not be told, so the person can remove access in their Google account. */
export async function revoke(deps: Deps, token: string): Promise<boolean> {
  try {
    const res = await send(deps, google(deps).revoke, { method: 'POST', body: new URLSearchParams({ token }) })
    return res.ok || res.status === 400 // 400: already revoked or expired
  } catch {
    return false
  }
}
