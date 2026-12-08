import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { db } from '../../data/db'
import { deleteMove, updateMove, type MovePatch } from '../../data/moves'
import { StorageFullError, addVideo, deleteVideo, isLargeVideo } from '../../data/videos'
import { formatBytes } from '../../domain/format'
import type { Hobby, LearningPath, Move, VideoMeta } from '../../data/types'
import { VideoPlayer } from '../../components/VideoPlayer'
import { MoveForm, type MoveFormValues } from './MoveForm'
import { ArrowLeft, Plus, Route, Trash2 } from 'lucide-react'
import './moves.css'

type MoveData = { move: Move | null; videos: VideoMeta[]; paths: LearningPath[] }

async function fetchMoveData(moveId: string): Promise<MoveData> {
  const move = (await db.moves.get(moveId)) ?? null
  if (!move) return { move, videos: [], paths: [] }
  const recs = await db.videos.where({ moveId }).toArray()
  const videos = recs
    .map(({ blob: _blob, ...meta }) => meta)
    .sort((a, b) => a.createdAt - b.createdAt)
  const paths = await db.paths.filter((p) => p.steps.includes(moveId)).toArray()
  return { move, videos, paths }
}

export function MoveDetailPage() {
  const { moveId = '' } = useParams()
  return <MoveDetail key={moveId} moveId={moveId} />
}

function MoveDetail({ moveId }: { moveId: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [move, setMove] = useState<Move | null | undefined>(undefined)
  const [values, setValues] = useState<MoveFormValues | null>(null)
  const [hobbies, setHobbies] = useState<Hobby[]>([])
  const [paths, setPaths] = useState<LearningPath[]>([])
  const [videos, setVideos] = useState<VideoMeta[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  )

  const apply = useCallback((data: MoveData) => {
    const m = data.move
    setMove(m)
    if (!m) return
    setValues((v) => v ?? { name: m.name, hobbyId: m.hobbyId, categoryId: m.categoryId, level: m.level, status: m.status, notes: m.notes })
    setVideos(data.videos)
    setPaths(data.paths)
  }, [])

  const reload = useCallback(async () => {
    apply(await fetchMoveData(moveId))
  }, [apply, moveId])

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchMoveData(moveId), db.hobbies.orderBy('order').toArray()])
      .then(([data, list]) => {
        if (cancelled) return
        apply(data)
        setHobbies(list)
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [apply, moveId])

  // The notice was handed over in history state; drop it so a reload or
  // Back/Forward doesn't show it again. It stays in component state.
  const hasStateNotice = (location.state as { notice?: string } | null)?.notice !== undefined
  useEffect(() => {
    if (hasStateNotice) navigate(location.pathname, { replace: true, state: null })
  }, [hasStateNotice, navigate, location.pathname])

  if (loadFailed) {
    return (
      <div className="move-page">
        <h1>Could not load this move</h1>
        <Link to="/">Home</Link>
      </div>
    )
  }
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
    try {
      await updateMove(moveId, patch)
      setMove(await db.moves.get(moveId))
    } catch {
      setNotice('Could not save your change')
    }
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
    setAdding(true)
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
    try {
      await reload()
    } finally {
      setAdding(false)
    }
  }

  async function onDeleteVideo(id: string) {
    if (!window.confirm('Delete this video?')) return
    await deleteVideo(id)
    await reload()
  }

  async function onDeleteMove() {
    if (!window.confirm('Delete this move and its videos?')) return
    await deleteMove(moveId)
    navigate(`/hobby/${move!.hobbyId}`, { replace: true })
  }

  const hobbyName = hobbies.find((h) => h.id === move.hobbyId)?.name ?? 'Moves'

  return (
    <div className="move-page">
      <header className="move-detail__header">
        <Link className="back-link" to={`/hobby/${move.hobbyId}`}>
          <ArrowLeft size={16} aria-hidden="true" />
          {hobbyName}
        </Link>
        <h1>{move.name}</h1>
      </header>
      {notice && <p role="alert" className="form-error">{notice}</p>}
      <MoveForm values={values} hobbies={hobbies} onChange={onChange} onNameBlur={onNameBlur} />

      <section className="move-section form-card card">
        <div className="move-section__head">
          <h2>Videos</h2>
          <label className="btn btn--file" aria-disabled={adding || undefined}>
            <Plus size={18} aria-hidden="true" />
            Add video
            <input type="file" accept="video/*" multiple hidden disabled={adding} onChange={onAddVideos} />
          </label>
        </div>
        {adding && <p role="status" className="notice">Saving video…</p>}
        {videos.length === 0 && !adding && <p className="muted">No videos yet.</p>}
        <ul className="video-list">
          {videos.map((v) => (
            <li key={v.id}>
              <VideoPlayer videoId={v.id} />
              <div className="video-list__row">
                <span className="muted video-list__meta">
                  {v.fileName} · {formatBytes(v.sizeBytes)}
                </span>
                <button type="button" className="btn btn--ghost" onClick={() => onDeleteVideo(v.id)}>
                  <Trash2 size={16} aria-hidden="true" />
                  Delete video
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="move-section form-card card">
        <h2>In paths</h2>
        {paths.length === 0 ? (
          <p className="muted">Not in any path.</p>
        ) : (
          <ul className="chip-list">
            {paths.map((p) => (
              <li key={p.id}>
                <Link className="chip-link" to={`/paths/${p.id}`}>
                  <Route size={14} aria-hidden="true" />
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn--danger" onClick={onDeleteMove}>
        <Trash2 size={16} aria-hidden="true" />
        Delete move
      </button>
    </div>
  )
}
