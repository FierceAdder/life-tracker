import { createClient, type User } from '@supabase/supabase-js'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const anonKey: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY

// supabase-js's own default, set here so that storedUser() reads the same place.
const storageKey = url && `sb-${new URL(url).hostname.split('.')[0]}-auth-token`

// null without a server, so /demo still runs. Check it before using it.
// No retries inside supabase-js: a save or load that cannot reach the server should say so quickly.
export const supabase = url && anonKey ? createClient(url, anonKey, { db: { retry: false }, auth: { storageKey } }) : null

/**
 * Who the sign-in kept on this device belongs to, expired or not. supabase-js has no public way to ask
 * once it cannot refresh, so this reads its stored session. Signing out or a rejected session removes it.
 */
export function storedUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey ?? '') ?? 'null')?.user ?? null
  } catch {
    return null
  }
}
