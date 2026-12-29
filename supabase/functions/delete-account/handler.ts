// Deletes the signed-in person: revokes Google access, then removes the user, which removes their rows.
// The request body is never read: who gets deleted comes only from the sign-in token.
import { bearer, connections, cors, type Deps, json, need, revoke, send, serviceHeaders, userOf } from '../_shared/common.ts'

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async req => {
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(deps) })
      if (req.method !== 'POST') return json(deps, { error: 'not_found' }, 404)
      const user = await userOf(deps, bearer(req))
      if (!user) return json(deps, { error: 'signed_out' }, 401)

      const [row] = await connections(deps, 'GET', { user_id: `eq.${user}`, select: 'refresh_token' })
      const revoked = row?.refresh_token ? await revoke(deps, row.refresh_token) : true

      const res = await send(deps, `${need(deps, 'SUPABASE_URL')}/auth/v1/admin/users/${user}`, {
        method: 'DELETE', headers: serviceHeaders(deps),
      })
      if (!res.ok) throw new Error(`deleting the user answered ${res.status}`)
      return json(deps, { deleted: true, revoked })
    } catch (error) {
      console.error(`delete-account: ${error instanceof Error ? error.message : 'failed'}`)
      return json(deps, { error: 'failed' }, 502)
    }
  }
}
