import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, CloudUpload, Play } from 'lucide-react'
import { db } from '../../data/db'
import { getLastExportAt, needsBackupReminder } from '../../backup/export'
import { continueList, countByStatus } from '../../domain/stats'
import { StatusCountsLine } from '../../components/StatusCounts'
import { HobbyAvatar } from '../../components/HobbyAvatar'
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
  const all = countByStatus(moves)
  const total = all.learned + all.learning + all.to_learn
  const pct = total === 0 ? 0 : Math.round((all.learned / total) * 100)

  return (
    <div className="home-page">
      <header className="home-hero">
        <div>
          <h1>Home</h1>
          <p className="page-subtitle">
            {total === 0 ? 'Log your first move to start tracking progress.' : `${pct}% of your moves are learned`}
          </p>
        </div>
      </header>

      <div className="stat-grid" aria-hidden="true">
        <div className="stat stat--learned">
          <span className="stat__value">{all.learned}</span>
          <span className="stat__label">Learned</span>
        </div>
        <div className="stat stat--learning">
          <span className="stat__value">{all.learning}</span>
          <span className="stat__label">Learning</span>
        </div>
        <div className="stat stat--to_learn">
          <span className="stat__value">{all.to_learn}</span>
          <span className="stat__label">To learn</span>
        </div>
      </div>

      {needsBackupReminder(lastExportAt, at) && (
        <Link className="backup-banner" to="/settings">
          <CloudUpload className="backup-banner__icon" aria-hidden="true" />
          <span className="backup-banner__text">{backupText(lastExportAt, at)}</span>
          <ChevronRight className="backup-banner__chevron" aria-hidden="true" />
        </Link>
      )}

      {next.length > 0 && (
        <section className="continue">
          <h2 className="section-title">Continue</h2>
          <ul className="continue__list">
            {next.map(({ path, next: move }) => (
              <li key={path.id}>
                <Link className="continue__item" to={`/paths/${path.id}`}>
                  <span className="continue__play" aria-hidden="true">
                    <Play size={16} fill="currentColor" />
                  </span>
                  <span className="continue__body">
                    <span className="continue__path">{path.name}</span>
                    <span className="muted">Next: {move.name}</span>
                  </span>
                  <ChevronRight className="continue__chevron" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hobbies">
        <h2 className="section-title">Hobbies</h2>
        <div className="hobby-grid">
          {hobbies.map((h) => {
            const counts = countByStatus(moves.filter((m) => m.hobbyId === h.id))
            const hobbyTotal = counts.to_learn + counts.learning + counts.learned
            const hobbyPct = hobbyTotal === 0 ? 0 : Math.round((counts.learned / hobbyTotal) * 100)
            return (
              <section key={h.id} className="hobby-card card">
                <div className="hobby-card__head">
                  <HobbyAvatar name={h.name} order={h.order} />
                  <h2 className="hobby-card__name">
                    <Link to={`/hobby/${h.id}`}>{h.name}</Link>
                  </h2>
                  <span className="hobby-card__pct" aria-hidden="true">
                    {hobbyPct}%
                  </span>
                </div>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label={`${h.name} progress`}
                  aria-valuemin={0}
                  aria-valuemax={hobbyTotal}
                  aria-valuenow={counts.learned}
                >
                  <div className="progress__fill" style={{ width: `${hobbyPct}%` }} />
                </div>
                <StatusCountsLine counts={counts} />
              </section>
            )
          })}
        </div>
      </section>
    </div>
  )
}
