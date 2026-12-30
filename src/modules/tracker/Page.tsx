import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { when } from '../../app/Dashboard/cardParts'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { useStore } from '../../data/StoreContext'
import { newItem, type Area, type Item } from '../../data/types'
import { isUrgent } from '../../lib/attention'
import { Button, linger, Panel, Row, Sheet, Stats, useLingering, useToast } from '../../ui'
import ItemEditor from '../college/ItemEditor'
import { bySoonest } from '../college/parts'
import { holdFocus } from '../shared/ItemList'
import MiniMonth from '../shared/MiniMonth'
import NameForm from './NameForm'
import './tracker.css'

export default function TrackerPage() {
  const { id } = useParams()
  const area = useStore().data.areas.find(a => a.id === id && a.module === 'tracker')
  if (!area) {
    return (
      <div className="tracker-page">
        <h1>This tracker does not exist</h1>
        <p><Link className="tracker-link" to="/">Back to dashboard</Link></p>
      </div>
    )
  }
  // Keyed so an open sheet never carries over to another tracker.
  return <Tracker key={area.id} area={area} />
}

const amount = ({ progress: p }: Item) => (p ? `${p.have} of ${p.target} ${p.unit}`.trim() : '')

function Tracker({ area }: { area: Area }) {
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const now = useNow()
  const items = useVisibleItems().filter(i => i.areaId === area.id).sort(bySoonest)
  const [editing, setEditing] = useState<Item | null>(null)
  const [sheet, setSheet] = useState<'rename' | 'delete' | null>(null)
  const [failed, setFailed] = useState('')
  // Undo takes one off what is there when it is pressed, not what was there when the toast appeared.
  const latest = useRef(store.data.items)
  latest.current = store.data.items

  const lingering = useLingering()
  const open = items.filter(i => !i.done || lingering.has(i.id))
  const finished = items.filter(i => i.done && !lingering.has(i.id))
  // Counted from every saved item, so nothing that goes is left out of the warning.
  const doomed = store.data.items.filter(i => i.areaId === area.id).length

  const save = (item: Item) => store.save('items', item).then(() => true, () => {
    toast('Could not save. Check your connection.')
    return false
  })
  const setHidden = (hidden: boolean) => {
    store.save('areas', { ...area, hidden }).catch(() => toast('Could not save. Check your connection.'))
  }

  async function addOne(item: Item) {
    const next = { ...item, progress: { ...item.progress!, have: item.progress!.have + 1 } }
    if (!await save(next)) return
    toast(`${item.title}: ${amount(next)}`, () => {
      const saved = latest.current.find(i => i.id === item.id)
      if (saved?.progress) save({ ...saved, progress: { ...saved.progress, have: saved.progress.have - 1 } })
    })
  }

  async function destroy() {
    try {
      await store.remove('areas', area.id)
      navigate('/')
    } catch {
      // The sheet is gone if the tracker vanished and came back, so say it in a toast too.
      toast('Could not delete. Check your connection and try again.')
      setFailed('Could not delete. Check your connection and try again.')
    }
  }

  if (area.hidden) {
    return (
      <div className="tracker-page">
        <h1>{area.name}</h1>
        <Panel>
          <p>This tracker is hidden. Its items are kept. You can show it again here or in Settings.</p>
          <Button type="button" variant="solid" className="tracker-show" onClick={() => setHidden(false)}>Show it</Button>
        </Panel>
      </div>
    )
  }

  const list = (rows: Item[]) => (
    <ul className={rows === open ? 'tracker-list open-list' : 'tracker-list'}>
      {rows.map(item => {
        const meta = [!item.done && item.date && when(item, item.date, item.time, now), amount(item)].filter(Boolean)
        return (
          <li key={item.id} className="tracker-line">
            <Row
              title={item.title}
              meta={meta.length > 0 && <span className="tracker-meta">{meta.map(m => <span key={String(m)}>{m}</span>)}</span>}
              urgent={isUrgent(item, now)}
              done={item.done}
              onToggle={() => { holdFocus(); if (!item.done) linger(item.id); void save({ ...item, done: !item.done }) }}
              onOpen={() => setEditing(item)}
            />
            {item.progress && !item.done && (
              <Button type="button" aria-label={`Add 1 to ${item.title}`} onClick={() => addOne(item)}>+1</Button>
            )}
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="tracker-page">
      <header className="tracker-head">
        <div className="life-head">
          <h1>{area.name}</h1>
          <Button type="button" variant="solid"
            onClick={() => setEditing(newItem({ module: 'tracker', kind: 'task', areaId: area.id, title: '' }))}>Add item</Button>
        </div>
        <div className="tracker-actions">
          <Button type="button" onClick={() => setSheet('rename')}>Rename</Button>
          <Button type="button" onClick={() => setHidden(true)}>Hide</Button>
          <Button type="button" variant="danger" onClick={() => { setFailed(''); setSheet('delete') }}>Delete tracker</Button>
        </div>
      </header>

      <div className="cols">
      <div className="life-box" tabIndex={-1}>
        <Panel title="Open">
          {open.length ? list(open) : <p className="tracker-dim">{finished.length ? 'Nothing open.' : 'Add the first thing to track. A date and progress are optional.'}</p>}
          {finished.length > 0 && (
            <details className="tracker-fold">
              <summary>Finished ({finished.length})</summary>
              {list(finished)}
            </details>
          )}
        </Panel>
      </div>
      <div className="cols-side">
        {items.length > 0 && <Panel title="So far"><Stats list={[['Open', open.length], ['Finished', finished.length]]} /></Panel>}
        <MiniMonth items={open} now={now} />
      </div>
      </div>

      <Sheet open={sheet === 'rename'} ask onClose={() => setSheet(null)} title="Rename tracker">
        <NameForm id={area.id} initial={area.name} action="Save" autoFocus onSave={async name => {
          await store.save('areas', { ...area, name })
          setSheet(null)
        }} />
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={`Delete ${area.name}?`}>
        <p>{doomed ? `Its ${doomed} ${doomed === 1 ? 'item goes' : 'items go'} too.` : 'It has nothing in it yet.'} This cannot be undone.</p>
        {failed && <p className="field-error" role="alert">{failed}</p>}
        <div className="tracker-actions tracker-confirm">
          <Button type="button" autoFocus onClick={() => setSheet(null)}>Keep it</Button>
          <Button type="button" variant="danger" onClick={destroy}>Delete {area.name}</Button>
        </div>
      </Sheet>
      {editing && <ItemEditor item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
