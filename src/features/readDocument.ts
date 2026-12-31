// Has a document read. On the laptop's dev server Claude Code does it; a hosted copy asks our server function, which asks Gemini.
import { supabase } from '../data/supabaseClient'

const laptop = import.meta.env.DEV

export const readingNote = laptop
  ? 'The file is sent to Claude through your own login and is not kept.'
  : "The file is sent to Google's Gemini to be read. This app does not keep it, but Google may keep it and use it to improve its products, so leave out anything private."
export const unavailable = laptop
  ? 'Reading is not available. Check that Claude Code is installed and signed in'
  : 'Reading is not available right now. Try again later'
export const overLimit = 'You have reached the limit for reading documents today. Try again tomorrow'
export const cannotRead = laptop ? 'Reading a document works on the laptop for now.' : 'Sign in to have a document read.'

/** The dev server's reader answers only this computer. A hosted demo has nobody signed in. */
export const canRead = () => laptop
  ? /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  : !!supabase && !/^\/demo(\/|$)/.test(location.pathname)

/** The checked answer, or why there is none. Never throws. */
export async function readDocument<T extends object>(job: 'timetable' | 'plan' | 'workout-plan', file: Blob, signal: AbortSignal): Promise<T | { error: string }> {
  try {
    if (laptop) {
      const res = await fetch(`/api/${job}`, { method: 'POST', body: file, signal })
      return await res.json().catch(() => ({ error: 'unavailable' }))
    }
    const { data, error } = await supabase!.functions.invoke(`read-document/${job}`, { body: file, signal })
    if (!error) return data
    return error.context instanceof Response ? await error.context.json() : { error: 'failed' }
  } catch {
    return { error: 'failed' }
  }
}
