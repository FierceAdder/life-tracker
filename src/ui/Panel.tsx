import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { openPanel } from './motion'

// The one glass surface. Never put a Panel inside another: each one is a blur layer.
// With `opens`, pressing the panel anywhere follows the link in it marked data-open, such as OpenArrow.
export function Panel({ title, action, opens, children }: { title?: string; action?: ReactNode; opens?: boolean; children: ReactNode }) {
  const id = useId()
  return (
    <section className={opens ? 'panel is-link' : 'panel'} aria-labelledby={title ? id : undefined} onClick={opens ? openPanel : undefined}>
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

export function OpenArrow({ to, name }: { to: string; name: string }) {
  return (
    <Link className="open-arrow" to={to} data-open="" aria-label={`Open ${name}`}>
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 5.5 15.5 12 9 18.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  )
}

/** Big numbers with a word under each. */
export function Stats({ list }: { list: [name: string, value: ReactNode][] }) {
  return <dl className="stats">{list.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
