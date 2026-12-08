import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { addNewMoveStep, addStep, deletePath, updatePath } from '../../data/paths'
import { LEVELS, LEVEL_LABEL, type Level, type LearningPath } from '../../data/types'
import { pathProgress } from '../../domain/stats'
import { ArrowLeft, Check, Pencil, Trash2 } from 'lucide-react'
import { StepList } from './StepList'
import './paths.css'

export function PathDetailPage() {
  const { pathId = '' } = useParams()
  return <PathDetail key={pathId} pathId={pathId} />
}

function PathEditor({ path, hobbyMoves, stepIds }: { path: LearningPath; hobbyMoves: { id: string; name: string }[]; stepIds: Set<string> }) {
  const navigate = useNavigate()
  const [name, setName] = useState(path.name)
  const [description, setDescription] = useState(path.description)
  const [query, setQuery] = useState('')
  const [newName, setNewName] = useState('')
  const [newLevel, setNewLevel] = useState<Level | ''>('')
  const [error, setError] = useState('')

  const q = query.trim().toLowerCase()
  const candidates = hobbyMoves.filter((m) => !stepIds.has(m.id) && m.name.toLowerCase().includes(q))

  async function saveName() {
    if (!name.trim()) {
      setName(path.name)
      return
    }
    if (name !== path.name) await updatePath(path.id, { name })
  }

  async function addNew() {
    if (!newName.trim()) {
      setError('Name is required')
      return
    }
    setError('')
    await addNewMoveStep(path.id, { name: newName, level: newLevel || null })
    setNewName('')
    setNewLevel('')
  }

  async function remove() {
    if (!window.confirm('Delete this path? Its moves are kept.')) return
    await deletePath(path.id)
    navigate(`/paths?hobby=${path.hobbyId}`)
  }

  return (
    <div className="path-edit card">
      <label className="field">
        Path name
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void saveName()} />
      </label>
      <label className="field">
        Path description
        <textarea
          value={description}
          rows={2}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => {
            if (description !== path.description) void updatePath(path.id, { description })
          }}
        />
      </label>

      <section className="path-edit__section">
        <h2>Add existing move</h2>
        <label className="field">
          Find a move
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <ul className="picker" aria-label="Moves to add">
          {candidates.map((m) => (
            <li key={m.id} className="picker__item">
              <span>{m.name}</span>
              <button type="button" className="btn" onClick={() => void addStep(path.id, m.id)}>
                Add
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="path-edit__section">
        <h2>Add new move</h2>
        <label className="field">
          New move name
          <input value={newName} onChange={(e) => setNewName(e.target.value)} />
        </label>
        <label className="field">
          Level
          <select value={newLevel} onChange={(e) => setNewLevel(e.target.value as Level | '')}>
            <option value="">None</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert" className="form-error">{error}</p>}
        <button type="button" className="btn btn--primary" onClick={() => void addNew()}>
          Add new move
        </button>
      </section>

      <button type="button" className="btn btn--danger" onClick={() => void remove()}>
        <Trash2 size={16} aria-hidden="true" />
        Delete path
      </button>
    </div>
  )
}

function PathDetail({ pathId }: { pathId: string }) {
  const [editing, setEditing] = useState(false)
  const data = useLiveQuery(async () => {
    const path = (await db.paths.get(pathId)) ?? null
    if (!path) return { path, hobbyMoves: [], stepMoves: [], categories: [] }
    // Step moves are loaded by id: a step's move may have since changed hobby.
    const [hobbyMoves, stepMoves, categories] = await Promise.all([
      db.moves.where({ hobbyId: path.hobbyId }).toArray(),
      db.moves.bulkGet(path.steps),
      db.categories.toArray(),
    ])
    return { path, hobbyMoves, stepMoves: stepMoves.filter((m) => m !== undefined), categories }
  }, [pathId])

  if (!data) return <p className="loading">Loading…</p>
  const { path, hobbyMoves, stepMoves, categories } = data
  if (!path) {
    return (
      <div className="path-page">
        <h1>Path not found</h1>
        <Link to="/paths">Paths</Link>
      </div>
    )
  }
  const movesById = new Map([...hobbyMoves, ...stepMoves].map((m) => [m.id, m]))
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]))
  const { learned, total, nextIndex } = pathProgress(path, movesById)

  return (
    <div className="path-page">
      <Link className="back-link" to={`/paths?hobby=${path.hobbyId}`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Paths
      </Link>
      <div className="path-header">
        <h1>{path.name}</h1>
        <button
          type="button"
          className={`btn${editing ? ' btn--primary' : ''}`}
          onClick={() => setEditing((e) => !e)}
        >
          {editing ? <Check size={18} aria-hidden="true" /> : <Pencil size={16} aria-hidden="true" />}
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      {path.description && <p className="path-description">{path.description}</p>}
      <div className="path-progress card">
      <p className="path-progress__label">{`${learned} / ${total} learned`}</p>
      <div
        className="progress"
        role="progressbar"
        aria-label={`${path.name} progress`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={learned}
      >
        <div className="progress__fill" style={{ width: total === 0 ? '0%' : `${(learned / total) * 100}%` }} />
      </div>
      </div>

      {total === 0 ? (
        <div className="empty-state">
          <p>No steps yet — tap Edit to add moves</p>
        </div>
      ) : (
        <StepList
          path={path}
          movesById={movesById}
          categoryNames={categoryNames}
          nextIndex={nextIndex}
          editing={editing}
        />
      )}

      {editing && (
        <PathEditor
          key={path.id}
          path={path}
          hobbyMoves={hobbyMoves.map((m) => ({ id: m.id, name: m.name }))}
          stepIds={new Set(path.steps)}
        />
      )}
    </div>
  )
}
