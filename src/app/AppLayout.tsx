import { NavLink, Outlet, useMatch, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Footprints, House, Plus, Route, Settings } from 'lucide-react'
import { db } from '../data/db'
import { getMeta } from '../data/meta'
import { InstallBanner } from '../components/InstallBanner'
import { HobbyAvatar } from '../components/HobbyAvatar'
import './layout.css'

function BrandMark() {
  return (
    <span className="brand__mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
        <rect x="3" y="13" width="4.5" height="8" rx="1.5" />
        <rect x="9.75" y="8" width="4.5" height="13" rx="1.5" />
        <rect x="16.5" y="3" width="4.5" height="18" rx="1.5" />
      </svg>
    </span>
  )
}

export function AppLayout() {
  const hobbies = useLiveQuery(() => db.hobbies.orderBy('order').toArray(), [])
  const lastHobbyId = useLiveQuery(() => getMeta<string>('lastHobbyId'), [])
  const hobbyMatch = useMatch('/hobby/:hobbyId')
  const moveMatch = useMatch('/moves/*')
  const [search] = useSearchParams()

  const currentHobbyId = hobbyMatch?.params.hobbyId ?? search.get('hobby') ?? undefined
  const validLast = hobbies?.some((h) => h.id === lastHobbyId) ? lastHobbyId : undefined
  const movesHobbyId = validLast ?? hobbies?.[0]?.id
  const movesTo = movesHobbyId ? `/hobby/${movesHobbyId}` : '/'
  const newMoveTo = hobbyMatch ? `/moves/new?hobby=${hobbyMatch.params.hobbyId}` : '/moves/new'
  const movesActive = !!hobbyMatch || !!moveMatch

  const linkClass = (active: boolean) => `nav-link${active ? ' active' : ''}`

  const navItems = (
    <>
      <NavLink to="/" end className={({ isActive }) => linkClass(isActive)}>
        <House className="nav-link__icon" aria-hidden="true" />
        <span>Home</span>
      </NavLink>
      <NavLink to={movesTo} className={() => linkClass(movesActive)}>
        <Footprints className="nav-link__icon" aria-hidden="true" />
        <span>Moves</span>
      </NavLink>
      <NavLink to="/paths" className={({ isActive }) => linkClass(isActive)}>
        <Route className="nav-link__icon" aria-hidden="true" />
        <span>Paths</span>
      </NavLink>
      <NavLink to="/settings" className={({ isActive }) => linkClass(isActive)}>
        <Settings className="nav-link__icon" aria-hidden="true" />
        <span>Settings</span>
      </NavLink>
    </>
  )

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">
          <BrandMark />
          Hobby Skills
        </span>
      </header>
      <aside className="sidebar">
        <div className="sidebar__title brand">
          <BrandMark />
          Hobby Skills
        </div>
        <nav aria-label="Main" className="sidebar__nav">
          {navItems}
        </nav>
        <div className="sidebar__section">Hobbies</div>
        <ul className="sidebar__hobbies">
          {hobbies?.map((h) => (
            <li key={h.id}>
              <NavLink
                to={`/hobby/${h.id}`}
                className={({ isActive }) => linkClass(isActive || currentHobbyId === h.id)}
              >
                <HobbyAvatar name={h.name} order={h.order} size="sm" />
                <span>{h.name}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </aside>
      <main className="content">
        <InstallBanner />
        <Outlet />
      </main>
      {!moveMatch && (
        <NavLink to={newMoveTo} className="fab" aria-label="New move">
          <Plus className="fab__icon" aria-hidden="true" />
          <span className="fab__label" aria-hidden="true">New move</span>
        </NavLink>
      )}
      <nav aria-label="Tabs" className="tabbar">
        {navItems}
      </nav>
    </div>
  )
}
