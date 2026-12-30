const ID = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/

/** The calendar id in whatever Google gives out: the id itself, a share link, an embed link or its iCal address. */
export function calendarId(raw: string): string | null {
  const text = raw.trim()
  if (ID.test(text)) return text
  let url: URL
  try {
    url = new URL(/<iframe[^>]+src="([^"]+)"/i.exec(text)?.[1].replaceAll('&amp;', '&') ?? text)
  } catch {
    return null
  }
  if (url.hostname !== 'google.com' && !url.hostname.endsWith('.google.com')) return null
  let found = url.searchParams.get('src') ?? url.searchParams.get('cid') ?? /\/ical\/([^/]+)\//.exec(url.pathname)?.[1] ?? ''
  try {
    found = decodeURIComponent(found)
    // A share link carries the id in base64.
    if (!found.includes('@')) found = atob(found.replaceAll('-', '+').replaceAll('_', '/'))
  } catch {
    return null
  }
  return ID.test(found) ? found : null
}
