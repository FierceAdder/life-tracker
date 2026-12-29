import { useId, type ReactNode } from 'react'

type Props = { title: string; meta?: ReactNode; done?: boolean; onToggle?: () => void; urgent?: boolean; onOpen?: () => void }

// urgent only tints meta, so meta must also say why in words ("Overdue", "Due today").
export function Row({ title, meta, done, onToggle, urgent, onOpen }: Props) {
  const id = useId()
  const text = (
    <>
      {done && !onToggle && <span className="sr-only">Done: </span>}
      <span className="row-title"><span className="strike">{title}</span></span>
      {meta && <span className="row-meta">{meta}</span>}
    </>
  )
  return (
    <div className={['row', done && 'is-done', urgent && 'is-urgent'].filter(Boolean).join(' ')}>
      {onToggle && (
        <span className="row-check">
          <input id={id} type="checkbox" aria-label={title} checked={!!done} onChange={onToggle} />
        </span>
      )}
      {onOpen ? <button type="button" className="row-main" onClick={onOpen}>{text}</button>
        : onToggle ? <label className="row-main" htmlFor={id}>{text}</label>
        : <div className="row-main">{text}</div>}
    </div>
  )
}
