// The built-in modules, in the order they are listed on screen. See docs/guide/architecture.md.
import type { ComponentType } from 'react'
import type { ModuleId } from '../data/types'
import CollegeCard from './college/Card'
import CollegePage from './college/Page'
import CollegeSettings from './college/Settings'
import ContestsCard from './contests/Card'
import ContestsPage from './contests/Page'
import EventsCard from './events/Card'
import EventsPage from './events/Page'
import GoalsCard from './goals/Card'
import GoalsPage from './goals/Page'
import GymCard from './gym/Card'
import GymPage from './gym/Page'
import HabitsCard from './habits/Card'
import HabitsPage from './habits/Page'
import PlansCard from './plans/Card'
import PlansPage from './plans/Page'
import QuestsCard from './quests/Card'
import QuestsPage from './quests/Page'

export const MODULES: { id: ModuleId; name: string; Page: ComponentType; Card: ComponentType; Settings?: ComponentType }[] = [
  { id: 'college', name: 'College', Page: CollegePage, Card: CollegeCard, Settings: CollegeSettings },
  { id: 'contests', name: 'Contests', Page: ContestsPage, Card: ContestsCard },
  { id: 'events', name: 'Events', Page: EventsPage, Card: EventsCard },
  { id: 'goals', name: 'Goals', Page: GoalsPage, Card: GoalsCard },
  { id: 'plans', name: 'Plans', Page: PlansPage, Card: PlansCard },
  { id: 'quests', name: 'Side quests', Page: QuestsPage, Card: QuestsCard },
  { id: 'habits', name: 'Habits', Page: HabitsPage, Card: HabitsCard },
  { id: 'gym', name: 'Gym', Page: GymPage, Card: GymCard },
]
