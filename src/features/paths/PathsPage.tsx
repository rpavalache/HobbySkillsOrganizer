import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { createPath } from '../../data/paths'
import { pathProgress } from '../../domain/stats'
import { ChevronRight, Plus } from 'lucide-react'
import { HobbyAvatar } from '../../components/HobbyAvatar'
import './paths.css'

export function PathsPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const hobbyFilter = params.get('hobby') ?? ''
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [hobbyId, setHobbyId] = useState('')
  const [error, setError] = useState('')

  const data = useLiveQuery(async () => {
    const [hobbies, paths, moves] = await Promise.all([
      db.hobbies.orderBy('order').toArray(),
      db.paths.toArray(),
      db.moves.toArray(),
    ])
    return { hobbies, paths, moves }
  }, [])

  if (!data) {
    return (
      <div className="paths-page">
        <h1>Paths</h1>
        <p className="loading">Loading…</p>
      </div>
    )
  }
  const { hobbies, paths, moves } = data
  const movesById = new Map(moves.map((m) => [m.id, m]))
  const hobbyNames = new Map(hobbies.map((h) => [h.id, h.name]))
  const hobbyOrder = new Map(hobbies.map((h) => [h.id, h.order]))
  const shown = paths
    .filter((p) => !hobbyFilter || p.hobbyId === hobbyFilter)
    .sort((a, b) => a.name.localeCompare(b.name))

  function openForm() {
    setHobbyId(hobbyFilter || hobbies[0]?.id || '')
    setName('')
    setDescription('')
    setError('')
    setCreating(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Name is required')
      return
    }
    const path = await createPath(hobbyId, name, description.trim())
    navigate(`/paths/${path.id}`)
  }

  return (
    <div className="paths-page">
      <header className="page-header">
        <div>
          <h1>Paths</h1>
          <p className="page-subtitle">Your learning roadmaps, one move at a time.</p>
        </div>
        {!creating && (
          <button type="button" className="btn btn--primary" onClick={openForm}>
            <Plus size={18} aria-hidden="true" />
            New path
          </button>
        )}
      </header>
      <div className="paths-toolbar">
        <label className="field">
          Hobby
          <select
            value={hobbyFilter}
            onChange={(e) => setParams(e.target.value ? { hobby: e.target.value } : {})}
          >
            <option value="">All hobbies</option>
            {hobbies.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {creating && (
        <form className="path-form card" onSubmit={(e) => void submit(e)}>
          <label className="field">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="field">
            Description
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </label>
          <label className="field">
            Hobby
            <select value={hobbyId} onChange={(e) => setHobbyId(e.target.value)}>
              {hobbies.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="path-form__actions">
            <button type="submit" className="btn btn--primary">
              Create
            </button>
            <button type="button" className="btn" onClick={() => setCreating(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {shown.length === 0 ? (
        <div className="empty-state">
          <p>No paths yet</p>
          <p>Create a path to plan which moves to learn next.</p>
        </div>
      ) : (
        <ul className="path-list">
          {shown.map((p) => {
            const { learned, total } = pathProgress(p, movesById)
            return (
              <li key={p.id} className="path-row card">
                <HobbyAvatar name={hobbyNames.get(p.hobbyId) ?? '?'} order={hobbyOrder.get(p.hobbyId)} />
                <div className="path-row__body">
                  <Link className="path-row__name" to={`/paths/${p.id}`}>{p.name}</Link>
                  <span className="path-row__meta">
                    <span className="muted">{hobbyNames.get(p.hobbyId) ?? ''}</span>
                    <span className="muted">{`${learned} / ${total} learned`}</span>
                  </span>
                  <div className="progress progress--thin" aria-hidden="true">
                    <div className="progress__fill" style={{ width: total === 0 ? '0%' : `${(learned / total) * 100}%` }} />
                  </div>
                </div>
                <ChevronRight className="path-row__chevron" aria-hidden="true" />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
