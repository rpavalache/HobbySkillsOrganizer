import { useEffect, useState } from 'react'
import { HashRouter } from 'react-router-dom'
import { ensureSeeded } from '../data/seed'
import { AppRoutes } from './routes'

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    ensureSeeded().then(() => {
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!ready) return <p className="loading" role="status">Loading…</p>
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  )
}
