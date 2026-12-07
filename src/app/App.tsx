import { useEffect, useState } from 'react'
import { HashRouter } from 'react-router-dom'
import { ensureSeeded } from '../data/seed'
import { AppRoutes } from './routes'

export default function App() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ensureSeeded().then(
      () => {
        if (!cancelled) setReady(true)
      },
      (err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (error !== null) {
    return (
      <p className="loading form-error" role="alert">
        Couldn't open the app's storage: {error}. Try reloading the page.
      </p>
    )
  }
  if (!ready) return <p className="loading" role="status">Loading…</p>
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  )
}
