import { useState } from 'react'
import { isIOS, isStandalone, shouldShowInstallBanner } from '../app/platform'

export function InstallBanner() {
  const [collapsed, setCollapsed] = useState(false)
  if (!shouldShowInstallBanner(isIOS(navigator.userAgent, navigator.maxTouchPoints), isStandalone())) {
    return null
  }
  return (
    <aside className="install-banner" role="note">
      <div className="install-banner__text">
        <strong>Install to Home Screen first — data added here won't appear in the installed app.</strong>
        {!collapsed && <p>Tap Share, then Add to Home Screen.</p>}
      </div>
      <button type="button" className="btn" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed}>
        {collapsed ? 'Show' : 'Hide'}
      </button>
    </aside>
  )
}
