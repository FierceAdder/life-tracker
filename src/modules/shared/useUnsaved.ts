import { useEffect } from 'react'

/** Asks before a link, a reload or a closed tab throws away something read but not saved yet. */
// shortcut: the browser's Back button is not caught, use a data router's blocker if that is needed
export function useUnsaved(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.('a[href]')
      if (!link || link.getAttribute('target') === '_blank' || link.getAttribute('href')!.startsWith('#') || e.metaKey || e.ctrlKey || e.shiftKey) return
      if (window.confirm('Leave without saving? What was read will be lost.')) return
      e.preventDefault()
      e.stopPropagation()
    }
    const unload = (e: BeforeUnloadEvent) => e.preventDefault()
    document.addEventListener('click', click, true)
    window.addEventListener('beforeunload', unload)
    return () => {
      document.removeEventListener('click', click, true)
      window.removeEventListener('beforeunload', unload)
    }
  }, [unsaved])
}
