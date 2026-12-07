import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../data/db'
import { deleteMove, updateMove, type MovePatch } from '../../data/moves'
import { StorageFullError, addVideo, deleteVideo, isLargeVideo } from '../../data/videos'
import { formatBytes } from '../../domain/format'
import type { Hobby, LearningPath, Move, VideoMeta } from '../../data/types'
import { VideoPlayer } from '../../components/VideoPlayer'
import { MoveForm, type MoveFormValues } from './MoveForm'
import './moves.css'

export function MoveDetailPage() {
  const { moveId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [move, setMove] = useState<Move | null | undefined>(undefined)
  const [values, setValues] = useState<MoveFormValues | null>(null)
  const [hobbies, setHobbies] = useState<Hobby[]>([])
  const [paths, setPaths] = useState<LearningPath[]>([])
  const [videos, setVideos] = useState<VideoMeta[]>([])
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  )

  const load = useCallback(async () => {
    const m = await db.moves.get(moveId)
    setMove(m ?? null)
    if (!m) return
    setValues((v) => v ?? { name: m.name, hobbyId: m.hobbyId, categoryId: m.categoryId, level: m.level, status: m.status, notes: m.notes })
    const recs = await db.videos.where({ moveId }).toArray()
    setVideos(
      recs
        .map(({ blob: _blob, ...meta }) => meta)
        .sort((a, b) => a.createdAt - b.createdAt),
    )
    setPaths(await db.paths.filter((p) => p.steps.includes(moveId)).toArray())
  }, [moveId])

  useEffect(() => {
    void load()
    void db.hobbies.orderBy('order').toArray().then(setHobbies)
  }, [load])

  if (move === undefined || (move && !values)) return <p className="loading">Loading…</p>
  if (move === null || !values) {
    return (
      <div className="move-page">
        <h1>Move not found</h1>
        <Link to="/">Home</Link>
      </div>
    )
  }

  async function persist(patch: MovePatch) {
    await updateMove(moveId, patch)
    setMove(await db.moves.get(moveId))
  }

  function onChange(patch: Partial<MoveFormValues>) {
    setValues((v) => (v ? { ...v, ...patch } : v))
    if (patch.name === undefined) void persist(patch)
  }

  function onNameBlur() {
    if (!values || !move) return
    const name = values.name.trim()
    if (name === '') {
      setValues({ ...values, name: move.name })
    } else if (name !== move.name) {
      setValues({ ...values, name })
      void persist({ name })
    }
  }

  async function onAddVideos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    setNotice(null)
    for (const file of files) {
      if (isLargeVideo(file.size) && !window.confirm(`${file.name} is ${formatBytes(file.size)}. Save it anyway?`)) {
        continue
      }
      try {
        await addVideo(moveId, file, file.name)
      } catch (err) {
        setNotice(err instanceof StorageFullError ? err.message : `Could not save ${file.name}`)
        if (err instanceof StorageFullError) break
      }
    }
    await load()
  }

  async function onDeleteVideo(id: string) {
    if (!window.confirm('Delete this video?')) return
    await deleteVideo(id)
    await load()
  }

  async function onDeleteMove() {
    if (!window.confirm('Delete this move and its videos?')) return
    await deleteMove(moveId)
    navigate(`/hobby/${move!.hobbyId}`, { replace: true })
  }

  return (
    <div className="move-page">
      <h1>{move.name}</h1>
      {notice && <p role="alert" className="form-error">{notice}</p>}
      <MoveForm values={values} hobbies={hobbies} onChange={onChange} onNameBlur={onNameBlur} />

      <section className="move-section">
        <h2>Videos</h2>
        {videos.length === 0 && <p className="muted">No videos yet.</p>}
        <ul className="video-list">
          {videos.map((v) => (
            <li key={v.id}>
              <VideoPlayer videoId={v.id} />
              <div className="video-list__row">
                <span className="muted">
                  {v.fileName} · {formatBytes(v.sizeBytes)}
                </span>
                <button type="button" className="btn" onClick={() => onDeleteVideo(v.id)}>
                  Delete video
                </button>
              </div>
            </li>
          ))}
        </ul>
        <label className="btn btn--file">
          Add video
          <input type="file" accept="video/*" multiple hidden onChange={onAddVideos} />
        </label>
      </section>

      <section className="move-section">
        <h2>In paths</h2>
        {paths.length === 0 ? (
          <p className="muted">Not in any path.</p>
        ) : (
          <ul>
            {paths.map((p) => (
              <li key={p.id}>
                <Link to={`/paths/${p.id}`}>{p.name}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn--danger" onClick={onDeleteMove}>
        Delete move
      </button>
    </div>
  )
}
