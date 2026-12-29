import { useVisibleItems } from '../../data/selectors'
import { newItem, type Item } from '../../data/types'
import { Panel, Row, Stats, useLingering } from '../../ui'
import { Fold, ItemLink, ModulePage, useToggleDone } from '../shared/ItemList'

// No dates, countdowns or urgent colour here: a side quest is never late.
export default function QuestsPage() {
  const items = useVisibleItems().filter(i => i.module === 'quests')
  const toggle = useToggleDone()
  const lingering = useLingering()
  const waiting = items.filter(i => !i.done || lingering.has(i.id))
  const done = items.filter(i => i.done && !lingering.has(i.id))

  const list = (rows: Item[], open: (item: Item) => void) => (
    <ul className={rows === waiting ? 'life-quests is-tiles open-list' : 'life-quests'}>
      {rows.map(i => (
        <li key={i.id}>
          <Row title={i.title} done={i.done} onOpen={() => open(i)}
            meta={i.note ? <span className="life-note">{i.note}</span> : undefined}
            onToggle={i.source === 'user' ? () => toggle(i) : undefined} />
          <ItemLink item={i} />
        </li>
      ))}
    </ul>
  )

  return (
    <ModulePage title="Side quests" add="Add side quest" blank={() => newItem({ module: 'quests', kind: 'quest', title: '' })}
      side={items.length > 0 && <Panel title="So far"><Stats list={[['Ideas', items.filter(i => !i.done).length], ['Done', items.filter(i => i.done).length]]} /></Panel>}>
      {open => (
        <Panel>
          {waiting.length > 0 && list(waiting, open)}
          {!items.length && <p className="life-empty">Things to try one day, just for fun, go here. They have no deadline.</p>}
          {items.length > 0 && !waiting.length && <p className="life-dim">Nothing on the list right now.</p>}
          <Fold label="Done" count={done.length}>{list(done, open)}</Fold>
        </Panel>
      )}
    </ModulePage>
  )
}
