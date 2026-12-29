import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Button } from './Button'

type Show = (message: string, undo?: () => void) => void
type Toast = { id: number; message: string; undo?: () => void; leaving?: boolean }

const ToastContext = createContext<Show | null>(null)
let nextId = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback<Show>((message, undo) => {
    setToasts(t => [...t.slice(-2), { id: ++nextId, message, undo }])
  }, [])
  const dismiss = useCallback((id: number) => {
    setToasts(t => t.map(x => (x.id === id ? { ...x, leaving: true } : x)))
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 180) // as long as .toast.is-leaving takes
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts" role="status">
        {toasts.map(t => <ToastItem key={t.id} toast={t} dismiss={dismiss} />)}
      </div>
    </ToastContext>
  )
}

function ToastItem({ toast, dismiss }: { toast: Toast; dismiss: (id: number) => void }) {
  const [held, setHeld] = useState(false)
  // The timer waits while the pointer or keyboard is on the toast, so Undo cannot vanish under a finger.
  useEffect(() => {
    if (held || toast.leaving) return
    const timer = setTimeout(() => dismiss(toast.id), toast.undo ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [held, toast, dismiss])
  return (
    <div className={toast.leaving ? 'toast is-leaving' : 'toast'} inert={toast.leaving} aria-hidden={toast.leaving} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <span>{toast.message}</span>
      {toast.undo && <Button onClick={() => { toast.undo!(); dismiss(toast.id) }}>Undo</Button>}
    </div>
  )
}

export function useToast(): Show {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast needs a ToastProvider above it')
  return show
}
