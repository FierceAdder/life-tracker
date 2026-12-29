import { createClient } from '@supabase/supabase-js'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL
const anonKey: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY

// null without a server, so /demo still runs. Check it before using it.
// No retries inside supabase-js: a save or load that cannot reach the server should say so quickly.
export const supabase = url && anonKey ? createClient(url, anonKey, { db: { retry: false } }) : null
