import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { updateMove } from '../../data/moves'
import { LEVELS, LEVEL_LABEL, STATUSES, STATUS_LABEL, type Level, type Status } from '../../data/types'
import { filterMoves, groupByCategory } from '../../domain/filters'
import { countByStatus, countsBy, type StatusCounts } from '../../domain/stats'
import { LevelBadge } from '../../components/LevelBadge'
import { StatusPill } from '../../components/StatusPill'
import './moves.css'

export function HobbyMovesPage() {
  const { hobbyId = '' } = useParams()
  return <HobbyMoves key={hobbyId} hobbyId={hobbyId} />
}

function BreakdownTable({
  title,
  rows,
}: {
  title: string
  rows: { label: string; counts: StatusCounts }[]
}) {
  return (
    <table className="breakdown-table">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{title.replace('By ', '')}</th>
          {STATUSES.map((s) => (
            <th key={s} scope="col">
              {STATUS_LABEL[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            {STATUSES.map((s) => (
              <td key={s}>{r.counts[s]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function HobbyMoves({ hobbyId }: { hobbyId: string }) {
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<Level | 'none' | ''>('')
  const [status, setStatus] = useState<Status | ''>('')

  const data = useLiveQuery(async () => {
    const hobby = (await db.hobbies.get(hobbyId)) ?? null
    const categories = await db.categories.where({ hobbyId }).toArray()
    const moves = await db.moves.where({ hobbyId }).toArray()
    return { hobby, categories, moves }
  }, [hobbyId])

  if (!data) return <p className="loading">Loading…</p>
  const { hobby, categories, moves } = data
  if (!hobby) {
    return (
      <div className="move-page">
        <h1>Hobby not found</h1>
        <Link to="/">Home</Link>
      </div>
    )
  }

  const counts = countByStatus(moves)
  const filtered = filterMoves(moves, {
    level: level === 'none' ? null : level || null,
    status: status || null,
    query,
  }).filter((m) => level !== 'none' || m.level === null)
  const groups = groupByCategory(filtered, categories)

  const byCategory = countsBy(moves, 'categoryId')
  const known = new Set(categories.map((c) => c.id))
  const categoryRows = categories
    .slice()
    .sort((a, b) => a.order - b.order)
    .filter((c) => byCategory.has(c.id))
    .map((c) => ({ label: c.name, counts: byCategory.get(c.id)! }))
  const uncategorized = countByStatus(moves.filter((m) => m.categoryId === null || !known.has(m.categoryId)))
  if (uncategorized.to_learn + uncategorized.learning + uncategorized.learned > 0) {
    categoryRows.push({ label: 'Uncategorized', counts: uncategorized })
  }
  const byLevel = countsBy(moves, 'level')
  const levelRows = [...LEVELS.map((l) => ({ label: LEVEL_LABEL[l], key: l as Level | null })), { label: 'No level', key: null }]
    .filter((r) => byLevel.has(r.key))
    .map((r) => ({ label: r.label, counts: byLevel.get(r.key)! }))

  return (
    <div className="move-page">
      <h1>{hobby.name}</h1>
      <p className="muted">
        {counts.learned} learned · {counts.learning} learning · {counts.to_learn} to learn
      </p>
      <Link className="btn btn--primary btn--file" to={`/moves/new?hobby=${hobbyId}`}>
        + New move
      </Link>

      {moves.length === 0 ? (
        <p className="muted">No moves yet</p>
      ) : (
        <>
          <div className="move-filters">
            <label className="field">
              Search
              <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label className="field">
              Level
              <select value={level} onChange={(e) => setLevel(e.target.value as Level | 'none' | '')}>
                <option value="">All levels</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {LEVEL_LABEL[l]}
                  </option>
                ))}
                <option value="none">No level</option>
              </select>
            </label>
            <label className="field">
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
                <option value="">All statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {groups.length === 0 && <p className="muted">No moves match these filters</p>}
          {groups.map((g) => (
            <section key={g.category?.id ?? 'uncategorized'} className="move-group">
              <h2>{g.category?.name ?? 'Uncategorized'}</h2>
              <ul className="move-rows">
                {g.moves.map((m) => (
                  <li key={m.id} className="move-row">
                    <Link className="move-row__name" to={`/moves/${m.id}`}>
                      {m.name}
                    </Link>
                    {m.videoIds.length > 0 && (
                      <span role="img" aria-label="Has video">
                        🎬
                      </span>
                    )}
                    <LevelBadge level={m.level} />
                    <StatusPill status={m.status} onChange={(next) => void updateMove(m.id, { status: next })} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <details className="breakdown">
            <summary>Breakdown</summary>
            <BreakdownTable title="By category" rows={categoryRows} />
            <BreakdownTable title="By level" rows={levelRows} />
          </details>
        </>
      )}
    </div>
  )
}
