import { useVisibleItems } from '../../data/selectors'
import { newItem, type Item } from '../../data/types'
import { Panel, Row } from '../../ui'
import { Fold, ItemLink, ModulePage, useToggleDone } from '../shared/ItemList'

// No dates, countdowns or urgent colour here: a side quest is never late.
export default function QuestsPage() {
  const items = useVisibleItems().filter(i => i.module === 'quests')
  const toggle = useToggleDone()
  const waiting = items.filter(i => !i.done)
  const done = items.filter(i => i.done)

  const list = (rows: Item[], open: (item: Item) => void) => (
    <ul className="life-quests">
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
    <ModulePage title="Side quests" add="Add side quest" blank={() => newItem({ module: 'quests', kind: 'quest', title: '' })}>
      {open => (
        <div className="life-narrow">
          <Panel>
            {waiting.length > 0 && list(waiting, open)}
            {!items.length && <p className="life-empty">Things to try one day, just for fun, go here. They have no deadline.</p>}
            {items.length > 0 && !waiting.length && <p className="life-dim">Nothing on the list right now.</p>}
            <Fold label="Done" count={done.length}>{list(done, open)}</Fold>
          </Panel>
        </div>
      )}
    </ModulePage>
  )
}
