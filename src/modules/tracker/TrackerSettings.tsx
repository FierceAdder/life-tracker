import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { newId, type Area } from '../../data/types'
import { Button, Panel, useToast } from '../../ui'
import NameForm from './NameForm'
import './tracker.css'

/** Brings its own panel, so do not put it inside one. */
export default function TrackerSettings() {
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  // Kept so that trying again after a failed save cannot make a second tracker.
  const [id] = useState(newId)
  const trackers = store.data.areas.filter(a => a.module === 'tracker')

  const flip = (area: Area) => {
    store.save('areas', { ...area, hidden: !area.hidden }).catch(() => toast('Could not save. Try again.'))
  }

  return (
    <Panel title="Your trackers">
      <p className="tracker-dim">A tracker is your own list: books, applications, anything.</p>
      <NameForm id={id} action="Create tracker" onSave={async name => {
        await store.save('areas', { id, module: 'tracker', name, hidden: false, subject: null })
        navigate(`/tracker/${id}`)
      }} />
      {trackers.length > 0 && (
        <ul className="tracker-list tracker-all">
          {trackers.map(a => (
            <li key={a.id} className="tracker-line">
              <div>
                <Link className="tracker-link" to={`/tracker/${a.id}`}>{a.name}</Link>
                {a.hidden && <span className="tracker-dim">Hidden</span>}
              </div>
              <Button type="button" aria-label={`${a.hidden ? 'Show' : 'Hide'} ${a.name}`} onClick={() => flip(a)}>
                {a.hidden ? 'Show' : 'Hide'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
