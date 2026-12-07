import { BackupSection } from './BackupSection'
import { HobbyManager } from './HobbyManager'
import { StorageSection } from './StorageSection'
import './settings.css'

export function SettingsPage() {
  return (
    <div className="settings-page">
      <h1>Settings</h1>
      <BackupSection />
      <StorageSection />
      <HobbyManager />
    </div>
  )
}
