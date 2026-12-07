import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { getLastExportAt, needsBackupReminder } from '../../backup/export'
import { continueList, countByStatus } from '../../domain/stats'
import { StatusCountsLine } from '../../components/StatusCounts'
import './home.css'

const DAY_MS = 86_400_000

function backupText(lastExportAt: number | undefined, now: number): string {
  if (lastExportAt === undefined) return 'Back up your moves — last backup: never'
  const days = Math.max(0, Math.floor((now - lastExportAt) / DAY_MS))
  return `Back up your moves — last backup: ${days === 0 ? 'today' : `${days} days ago`}`
}

export function HomePage({ now }: { now?: number }) {
  const data = useLiveQuery(async () => {
    const [hobbies, moves, paths, lastExportAt] = await Promise.all([
      db.hobbies.orderBy('order').toArray(),
      db.moves.toArray(),
      db.paths.toArray(),
      getLastExportAt(),
    ])
    return { hobbies, moves, paths, lastExportAt, at: now ?? Date.now() }
  }, [now])

  if (!data) {
    return (
      <div className="home-page">
        <h1>Home</h1>
        <p className="loading">Loading…</p>
      </div>
    )
  }
  const { hobbies, moves, paths, lastExportAt, at } = data
  const movesById = new Map(moves.map((m) => [m.id, m]))
  const next = continueList(paths, movesById, 3)

  return (
    <div className="home-page">
      <h1>Home</h1>
      {needsBackupReminder(lastExportAt, at) && (
        <Link className="backup-banner" to="/settings">
          {backupText(lastExportAt, at)}
        </Link>
      )}

      {hobbies.map((h) => {
        const counts = countByStatus(moves.filter((m) => m.hobbyId === h.id))
        const total = counts.to_learn + counts.learning + counts.learned
        return (
          <section key={h.id} className="hobby-card">
            <h2>
              <Link to={`/hobby/${h.id}`}>{h.name}</Link>
            </h2>
            <StatusCountsLine counts={counts} />
            <div
              className="progress"
              role="progressbar"
              aria-label={`${h.name} progress`}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={counts.learned}
            >
              <div
                className="progress__fill"
                style={{ width: total === 0 ? '0%' : `${(counts.learned / total) * 100}%` }}
              />
            </div>
          </section>
        )
      })}

      {next.length > 0 && (
        <section className="continue">
          <h2>Continue</h2>
          <ul className="continue__list">
            {next.map(({ path, next: move }) => (
              <li key={path.id}>
                <Link className="continue__item" to={`/paths/${path.id}`}>
                  <span className="continue__path">{path.name}</span>
                  <span className="muted">Next: {move.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
