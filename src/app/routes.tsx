import { Link, Route, Routes } from 'react-router-dom'
import { AppLayout } from './AppLayout'
import { HomePage } from '../features/home/HomePage'
import { HobbyMovesPage } from '../features/moves/HobbyMovesPage'
import { NewMovePage } from '../features/moves/NewMovePage'
import { MoveDetailPage } from '../features/moves/MoveDetailPage'
import { PathsPage } from '../features/paths/PathsPage'
import { PathDetailPage } from '../features/paths/PathDetailPage'
import { SettingsPage } from '../features/settings/SettingsPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="hobby/:hobbyId" element={<HobbyMovesPage />} />
        <Route path="moves/new" element={<NewMovePage />} />
        <Route path="moves/:moveId" element={<MoveDetailPage />} />
        <Route path="paths" element={<PathsPage />} />
        <Route path="paths/:pathId" element={<PathDetailPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
          path="*"
          element={
            <div className="empty-state">
              <p>Page not found</p>
              <Link className="btn" to="/">
                Go to Home
              </Link>
            </div>
          }
        />
      </Route>
    </Routes>
  )
}
