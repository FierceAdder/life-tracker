import CardGrid from './CardGrid'
import FourteenDays from './FourteenDays'
import TodayPlan from '../../modules/plans/TodayPlan'
import TopStrip from './TopStrip'
import { useNow } from './useNow'
import './dash.css'

export default function Dashboard() {
  const now = useNow()
  return (
    <div className="dash">
      <TopStrip now={now} />
      <TodayPlan now={now} />
      <FourteenDays now={now} />
      <CardGrid />
    </div>
  )
}
