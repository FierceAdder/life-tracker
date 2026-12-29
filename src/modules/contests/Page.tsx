import { Link } from 'react-router'
import { useNow } from '../../app/Dashboard/useNow'
import { useVisibleItems } from '../../data/selectors'
import { newItem } from '../../data/types'
import { toDateStr } from '../../lib/dates'
import { Panel } from '../../ui'
import AheadSide from '../shared/AheadSide'
import { Agenda, clock, countdown, day, length, ModulePage, type Entry } from '../shared/ItemList'

export default function ContestsPage() {
  const items = useVisibleItems().filter(i => i.module === 'contests')
  const now = useNow()
  const today = toDateStr(now)

  // How long until it starts is what matters here, so that leads the row.
  const lead = (e: Entry) => <span className="life-countdown">{e.past ? day(e, today) : countdown(e, today)}</span>
  const details = (e: Entry) => {
    const when = day(e, today)
    // The countdown already says Today and Tomorrow.
    const repeated = e.past || when === 'Today' || when === 'Tomorrow'
    return [repeated ? '' : when || 'No date', clock(e), length(e)]
  }

  return (
    <ModulePage title="Contests" add="Add contest" blank={() => newItem({ module: 'contests', kind: 'contest', title: '' })}
      side={<AheadSide items={items} now={now} />}>
      {open => (
        <>
          <Panel>
            {items.length
              ? <Agenda items={items} now={now} onOpen={open} lead={lead} details={details} />
              : <p className="life-empty">Coding rounds, hackathons, quizzes and anything else you compete in go here.</p>}
          </Panel>
          {!items.some(i => i.source === 'google') && (
            <p className="life-hint">You can connect a contest calendar under <Link to="/settings">Settings</Link>.</p>
          )}
        </>
      )}
    </ModulePage>
  )
}
