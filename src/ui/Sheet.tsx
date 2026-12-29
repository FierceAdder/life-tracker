import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'

type Props = { open: boolean; onClose: () => void; title: string; children: ReactNode }

// Rises from the bottom on a phone, sits centred on a laptop.
export function Sheet({ open, ...props }: Props) {
  return open ? createPortal(<OpenSheet {...props} />, document.body) : null
}

function OpenSheet({ onClose, title, children }: Omit<Props, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Read during render: a child with autoFocus takes focus before any effect runs.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const pressedBackdrop = useRef(false)

  useEffect(() => {
    const dialog = ref.current!
    const inside = dialog.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
    dialog.showModal()
    ;(inside ?? dialog).focus()
    return () => {
      dialog.close()
      opener?.focus()
    }
  }, [opener])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={id}
      tabIndex={-1}
      onCancel={e => { e.preventDefault(); onClose() }}
      onKeyDown={e => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        e.stopPropagation() // a sheet opened from a sheet closes one at a time
        onClose()
      }}
      // Only a press that starts and ends on the backdrop closes, so selecting text and letting go outside does not.
      onPointerDown={e => { pressedBackdrop.current = e.target === e.currentTarget }}
      onClick={e => { if (pressedBackdrop.current && e.target === e.currentTarget) onClose() }}
    >
      <div className="sheet-body">
        <header className="panel-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
