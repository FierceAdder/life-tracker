// Motion that CSS cannot do alone. Curves and times are explained in docs/guide/look.md.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type MouseEvent } from 'react'

/** The person asked their device for less motion: fades stay, movement goes. */
export const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Where the last press was, and whether it was a press at all: what the keyboard does never moves.
let press: { x: number; y: number; card: boolean } | null = null

/** For a panel with an `a[data-open]` in it: a click anywhere that is not on a control follows that link. */
export function openPanel(e: MouseEvent<HTMLElement>) {
  if ((e.target as Element).closest('a, button, input, select, textarea, label, summary') || getSelection()?.toString()) return
  e.currentTarget.querySelector('a[data-open]')?.dispatchEvent(new window.MouseEvent('click', {
    bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey,
  }))
}

/** A new page arrives: it grows out of the panel that was pressed, or rises a little when a menu was used. */
export function usePageEntrance(path: string) {
  useEffect(() => {
    const pressed = (e: Event) => {
      const at = e as unknown as PointerEvent
      press = { x: at.clientX, y: at.clientY, card: !!(e.target as Element).closest?.('.panel') }
    }
    const typed = () => { press = null }
    addEventListener('pointerdown', pressed, true)
    addEventListener('keydown', typed, true)
    return () => {
      removeEventListener('pointerdown', pressed, true)
      removeEventListener('keydown', typed, true)
    }
  }, [])

  const first = useRef(true)
  useLayoutEffect(() => {
    const from = press
    const loading = first.current
    if (!loading && !from) return // the keyboard, or Back
    // The cards of the dashboard are placed one step after it renders.
    const frame = requestAnimationFrame(() => {
      first.current = false
      const parts = document.querySelectorAll<HTMLElement>('#main .panel, #main h1')
      parts.forEach((part, i) => {
        if (!part.animate) return
        // Each part fades itself: fading their parent would switch the blur of the glass off meanwhile.
        const box = part.getBoundingClientRect()
        const grow = from?.card && !loading
        const start = calm() ? {} : grow
          ? { transformOrigin: `${from.x - box.left}px ${from.y - box.top}px`, transform: 'scale(.92)' }
          : { transform: `translateY(${loading ? 14 : 8}px)` }
        const end = calm() ? {} : { transformOrigin: 'transformOrigin' in start ? start.transformOrigin : 'center', transform: 'none' }
        part.animate([{ opacity: 0, ...start }, { opacity: 1, ...end }], {
          duration: grow ? 300 : loading ? 420 : 200,
          delay: Math.min(i, 8) * (loading ? 40 : grow ? 18 : 0),
          easing: 'cubic-bezier(.23, 1, .32, 1)', // --ease-out
          fill: 'backwards',
        })
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [path])
}

/** Tells the glass under the pointer where the light is. */
export function useGlassLight() {
  useEffect(() => {
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0
    const move = (e: globalThis.PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const glass = (e.target as Element).closest?.<HTMLElement>('.panel, .rail')
        if (!glass) return
        const box = glass.getBoundingClientRect()
        glass.style.setProperty('--lx', `${e.clientX - box.left}px`)
        glass.style.setProperty('--ly', `${e.clientY - box.top}px`)
      })
    }
    addEventListener('pointermove', move, { passive: true })
    return () => { cancelAnimationFrame(frame); removeEventListener('pointermove', move) }
  }, [])
}

// Things ticked a moment ago. Lists of open things keep showing them until they have been seen struck through.
let held: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()
const hold = (next: Set<string>) => { held = next; listeners.forEach(l => l()) }

export function linger(id: string) {
  hold(new Set(held).add(id))
  setTimeout(() => hold(new Set([...held].filter(x => x !== id))), 760) // as long as `leave` in tokens.css, delay included
}

export const useLingering = () => useSyncExternalStore(
  listener => { listeners.add(listener); return () => listeners.delete(listener) },
  () => held,
)
