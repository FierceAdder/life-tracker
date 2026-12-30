// One style for every icon: 24px grid, 1.6 stroke, round ends, drawn with the text colour.
import type { ModuleId } from '../data/types'

const paths = {
  dashboard: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  calendar: 'M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM4 10h16M8.5 3.5v4M15.5 3.5v4',
  add: 'M12 5v14M5 12h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM9 15a2 2 0 1 0 0 4a2 2 0 0 0 0-4z',
  tracker: 'M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01',
  college: 'M2.5 9L12 4.5L21.5 9L12 13.5zM6.5 11v5c1.5 1.7 3.4 2.5 5.5 2.5s4-.8 5.5-2.5v-5M21.5 9v5',
  contests: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5v1a3.5 3.5 0 0 0 3.7 3.5M16 6h3.5v1a3.5 3.5 0 0 1-3.7 3.5M12 13v4M8.5 20h7M9.5 20c0-2 1-3 2.5-3s2.5 1 2.5 3',
  events: 'M12 3.5l2.5 5.3l5.8.700l-4.3 4l1.1 5.7L12 16.4l-5.1 2.8L8 13.5l-4.3-4l5.8-.700z',
  goals: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 12h.01',
  quests: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM15.5 8.5l-2 5l-5 2l2-5z',
  habits: 'M19.5 11a7.5 7.5 0 0 0-13.3-3.5L4.5 9.5M4.5 4.5v5h5M4.5 13a7.5 7.5 0 0 0 13.3 3.5l1.7-2M19.5 19.5v-5h-5',
  plans: 'M9 4h6v3H9zM9 5.5H6.5a1 1 0 0 0-1 1V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1H15M9 13.5l2 2l4-4',
  gym: 'M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10',
} satisfies Record<ModuleId, string> & Record<string, string>

export type IconName = keyof typeof paths

// Decorative: the control around it carries the name.
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.6 : 1.6}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
