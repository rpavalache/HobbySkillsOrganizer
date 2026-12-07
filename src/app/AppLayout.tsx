import { NavLink, Outlet, useMatch, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../data/db'
import { getMeta } from '../data/meta'
import { InstallBanner } from '../components/InstallBanner'
import './layout.css'

export function AppLayout() {
  const hobbies = useLiveQuery(() => db.hobbies.orderBy('order').toArray(), [])
  const lastHobbyId = useLiveQuery(() => getMeta<string>('lastHobbyId'), [])
  const hobbyMatch = useMatch('/hobby/:hobbyId')
  const [search] = useSearchParams()

  const currentHobbyId = hobbyMatch?.params.hobbyId ?? search.get('hobby') ?? undefined
  const validLast = hobbies?.some((h) => h.id === lastHobbyId) ? lastHobbyId : undefined
  const movesHobbyId = validLast ?? hobbies?.[0]?.id
  const movesTo = movesHobbyId ? `/hobby/${movesHobbyId}` : '/'
  const newMoveTo = hobbyMatch ? `/moves/new?hobby=${hobbyMatch.params.hobbyId}` : '/moves/new'

  const navItems = (
    <>
      <NavLink to="/" end className="nav-link">
        Home
      </NavLink>
      <NavLink to={movesTo} className="nav-link" end={false}>
        Moves
      </NavLink>
      <NavLink to="/paths" className="nav-link">
        Paths
      </NavLink>
      <NavLink to="/settings" className="nav-link">
        Settings
      </NavLink>
    </>
  )

  return (
    <div className="shell">
      <header className="topbar">Hobby Skills</header>
      <aside className="sidebar">
        <div className="sidebar__title">Hobby Skills</div>
        <nav aria-label="Main" className="sidebar__nav">
          {navItems}
        </nav>
        <div className="sidebar__section">Hobbies</div>
        <ul className="sidebar__hobbies">
          {hobbies?.map((h) => (
            <li key={h.id}>
              <NavLink
                to={`/hobby/${h.id}`}
                className={({ isActive }) => `nav-link${isActive || currentHobbyId === h.id ? ' active' : ''}`}
              >
                {h.name}
              </NavLink>
            </li>
          ))}
        </ul>
      </aside>
      <main className="content">
        <InstallBanner />
        <Outlet />
      </main>
      <NavLink to={newMoveTo} className="fab" aria-label="New move">
        <span className="fab__plus" aria-hidden="true">+</span>
        <span className="fab__label" aria-hidden="true"> New move</span>
      </NavLink>
      <nav aria-label="Tabs" className="tabbar">
        {navItems}
      </nav>
    </div>
  )
}
