import { Link } from 'react-router'
import { useStore } from '../../data/StoreContext'
import { useVisibleItems } from '../../data/selectors'
import type { ItemKind } from '../../data/types'
import { addDays, toDateStr } from '../../lib/dates'
import { occurrences } from '../../lib/occurrences'
import { OpenArrow, Panel } from '../../ui'

// Classes and habits stay unmarked, or every day would look full.
const MARKED: ItemKind[] = ['exam', 'assignment', 'event', 'contest']
const MOST = 3

export default function FourteenDays({ now }: { now: Date }) {
  const { logs } = useStore().data
  const items = useVisibleItems().filter(i => MARKED.includes(i.kind))
  const today = toDateStr(now)
  const found = occurrences(items, logs, today, addDays(today, 13))
    .filter(o => o.status !== 'done' && o.status !== 'cancelled')

  return (
    <div className="dash-strip">
      <Panel title="Next 14 days" opens action={<div className="dash-strip-action">
        <p className="dash-legend">
          <span><i className="dash-mark dash-mark-exam" aria-hidden="true" />Exam</span>
          <span><i className="dash-mark" aria-hidden="true" />Assignment, event or contest</span>
        </p>
        <OpenArrow to="/calendar" name="the whole calendar" />
      </div>}>
        <ol className="dash-days">
          {Array.from({ length: 14 }, (_, n) => {
            const date = addDays(today, n)
            const kinds = found.filter(o => o.date === date).map(o => o.item.kind)
            // Exams first, so one is never hidden behind the "+n".
            kinds.sort((a, b) => Number(b === 'exam') - Number(a === 'exam'))
            const at = new Date(`${date}T12:00`)
            const counts = MARKED.flatMap(kind => {
              const count = kinds.filter(k => k === kind).length
              return count ? [`${count} ${kind}${count > 1 ? 's' : ''}`] : []
            })
            const day = at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
            return (
              <li key={date}>
                <Link
                  className={n === 0 ? 'dash-day is-today' : 'dash-day'}
                  to={`/calendar?day=${date}`}
                  aria-label={`${n === 0 ? 'Today, ' : ''}${day}: ${counts.join(', ') || 'nothing marked'}`}
                >
                  <span className="dash-weekday">{at.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                  <span className="dash-number">{at.getDate()}</span>
                  <span className="dash-marks">
                    {kinds.slice(0, MOST).map((kind, i) => <i key={i} className={kind === 'exam' ? 'dash-mark dash-mark-exam' : 'dash-mark'} />)}
                    {kinds.length > MOST && <span>+{kinds.length - MOST}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      </Panel>
    </div>
  )
}
