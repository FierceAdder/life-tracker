import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useStore } from '../data/StoreContext'
import QuickAdd from '../features/quickadd/QuickAdd'
import { MODULES } from '../modules/registry'
import { Icon, Sheet, ToastProvider, useGlassLight, usePageEntrance, type IconName } from '../ui'

type Dest = { to: string; name: string; icon: IconName }

const top: Dest[] = [
  { to: '/', name: 'Dashboard', icon: 'dashboard' },
  { to: '/calendar', name: 'Calendar', icon: 'calendar' },
]
const settings: Dest = { to: '/settings', name: 'Settings', icon: 'settings' }

function Links({ to, onClick }: { to: Dest[]; onClick?: () => void }) {
  return to.map(d => (
    <NavLink key={d.to} to={d.to} end className="nav-link" onClick={onClick}>
      <Icon name={d.icon} />
      <span>{d.name}</span>
    </NavLink>
  ))
}

// Both navigations are always in the page; tokens.css shows the rail from 900px and the bar below that.
export default function Shell() {
  const { profile, areas } = useStore().data
  const { pathname } = useLocation()
  const [more, setMore] = useState(false)
  const rest: Dest[] = [
    ...MODULES.filter(m => profile.modules.includes(m.id)).map(m => ({ to: `/m/${m.id}`, name: m.name, icon: m.id })),
    ...areas.filter(a => a.module === 'tracker' && !a.hidden).map(a => ({ to: `/tracker/${a.id}`, name: a.name, icon: 'tracker' as const })),
  ]
  const close = () => setMore(false)
  usePageEntrance(pathname)
  useGlassLight()
  const inMore = !top.some(d => d.to === pathname)

  return (
    <ToastProvider>
      <a className="skip" href="#main">Skip to content</a>
      <nav className="rail" aria-label="Main">
        <div className="rail-scroll"><Links to={[...top, ...rest]} /></div>
        <Links to={[settings]} />
      </nav>
      <main id="main" tabIndex={-1}>
        <QuickAdd />
        <Outlet />
      </main>
      <nav className="bar" aria-label="Phone">
        <Links to={top} />
        <button type="button" className="nav-link" onClick={() => window.dispatchEvent(new Event('quickadd:open'))}>
          <Icon name="add" /><span>Add</span>
        </button>
        <button type="button" className={`nav-link ${inMore ? 'active' : ''}`} aria-haspopup="dialog" onClick={() => setMore(true)}>
          <Icon name="more" /><span>More</span>
        </button>
      </nav>
      <Sheet open={more} onClose={close} title="More">
        <nav className="sheet-nav" aria-label="More">
          <Links to={[...rest, settings]} onClick={close} />
        </nav>
      </Sheet>
    </ToastProvider>
  )
}
