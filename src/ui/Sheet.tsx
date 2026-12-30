import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'
import { calm } from './motion'

/** `ask`: closing by hand asks first once something was typed or chosen. Saving calls the owner's own close, so it never asks. */
type Props = { open: boolean; onClose: () => void; title: string; ask?: boolean; children: ReactNode }

const EASE = 'cubic-bezier(.32, .72, 0, 1)' // --ease

// Rises from the bottom on a phone, sits centred on a laptop.
export function Sheet({ open, ...props }: Props) {
  return open ? createPortal(<OpenSheet {...props} />, document.body) : null
}

// Whoever opened the sheet usually stops rendering it to close it, so a picture of it plays the way out.
function playExit(dialog: HTMLDialogElement, dragged: number, scrolled: number) {
  if (!dialog.animate) return
  const ghost = dialog.cloneNode(true) as HTMLElement
  ghost.classList.add('is-leaving')
  ghost.inert = true
  ghost.ariaHidden = 'true'
  ghost.style.transform = ''
  for (const el of [ghost, ...ghost.querySelectorAll('[id]')]) el.removeAttribute('id')
  const shade = document.createElement('div')
  shade.className = 'sheet-shade'
  document.body.append(shade, ghost)
  ghost.scrollTop = scrolled
  const phone = window.matchMedia('(max-width: 899px)').matches && !calm()
  const time = { duration: phone ? 240 : 160, easing: EASE, fill: 'forwards' } as const
  shade.animate({ opacity: [1, 0] }, time)
  ghost.animate(phone ? { transform: [`translateY(${dragged}px)`, 'translateY(100%)'] }
    : { opacity: [1, 0], transform: ['none', calm() ? 'none' : 'scale(.97)'] }, time)
    .finished.finally(() => { shade.remove(); ghost.remove() })
}

function OpenSheet({ onClose: leave, title, ask, children }: Omit<Props, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const touched = useRef(false)
  const onClose = () => { if (!ask || !touched.current || window.confirm('Discard your changes?')) leave() }
  const id = useId()
  // Read during render: a child with autoFocus takes focus before any effect runs.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const pressedBackdrop = useRef(false)
  const drag = useRef<{ from: number; at: number; time: number; speed: number } | null>(null)
  const dragged = useRef(0)
  const scrolled = useRef(0)

  useEffect(() => {
    const dialog = ref.current!
    const inside = dialog.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
    dialog.showModal()
    ;(inside ?? dialog).focus()
    return () => {
      // Still in the page means React is only re-running effects, not closing.
      if (!dialog.isConnected) playExit(dialog, dragged.current, scrolled.current)
      dialog.close()
      opener?.focus()
    }
  }, [opener])

  // On a phone the heading can be pulled down to close: it follows the finger, and a flick is enough.
  const grab = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as Element).closest('button') || !window.matchMedia?.('(max-width: 899px)').matches || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { from: e.clientY, at: e.clientY, time: e.timeStamp, speed: 0 }
  }
  const pull = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    d.speed = (e.clientY - d.at) / Math.max(1, e.timeStamp - d.time)
    d.at = e.clientY
    d.time = e.timeStamp
    const by = d.at - d.from
    dragged.current = by > 0 ? by : by / 6 // upwards it only gives a little
    ref.current!.style.transition = 'none'
    ref.current!.style.transform = `translateY(${dragged.current}px)`
  }
  const drop = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const dialog = ref.current!
    if (dragged.current > dialog.offsetHeight / 3 || (dragged.current > 12 && d.speed > .4)) onClose()
    // Also when closing: a sheet that is busy saving may refuse, and must not stay half way.
    dialog.style.transition = ''
    dialog.style.transform = ''
    queueMicrotask(() => { if (dialog.isConnected) dragged.current = 0 })
  }

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={id}
      tabIndex={-1}
      onScroll={e => { scrolled.current = e.currentTarget.scrollTop }}
      onInput={() => { touched.current = true }}
      onCancel={e => { e.preventDefault(); onClose() }}
      onKeyDown={e => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation() // a sheet opened from a sheet closes one at a time
        onClose()
      }}
      // Only a press that starts and ends on the backdrop closes, so selecting text and letting go outside does not.
      onPointerDown={e => { pressedBackdrop.current = e.target === e.currentTarget }}
      onClick={e => {
        if ((e.target as Element).closest('[aria-pressed]')) touched.current = true
        if (pressedBackdrop.current && e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet-body">
        <header className="panel-head" onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
