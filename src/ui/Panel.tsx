import { useId, type ReactNode } from 'react'

// The one glass surface. Never put a Panel inside another: each one is a blur layer.
export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section className="panel" aria-labelledby={title ? id : undefined}>
      {(title || action) && (
        <header className="panel-head">
          {title && <h2 id={id}>{title}</h2>}
          {action && <div className="panel-action">{action}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
