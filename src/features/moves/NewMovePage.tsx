import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { db } from '../../data/db'
import { getMeta } from '../../data/meta'
import { createMove } from '../../data/moves'
import { StorageFullError, addVideo, isLargeVideo } from '../../data/videos'
import { formatBytes } from '../../domain/format'
import type { Hobby } from '../../data/types'
import { MoveForm, type MoveFormValues } from './MoveForm'
import { Film } from 'lucide-react'
import './moves.css'

const EMPTY: MoveFormValues = {
  name: '',
  hobbyId: '',
  categoryId: null,
  level: null,
  status: 'learning',
  notes: '',
}

export function NewMovePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const hobbyParam = params.get('hobby')
  const [hobbies, setHobbies] = useState<Hobby[] | null>(null)
  const [values, setValues] = useState<MoveFormValues>(EMPTY)
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const list = await db.hobbies.orderBy('order').toArray()
      const last = await getMeta<string>('lastHobbyId')
      const ids = new Set(list.map((h) => h.id))
      const pick = [hobbyParam, last].find((id): id is string => !!id && ids.has(id)) ?? list[0]?.id ?? ''
      if (cancelled) return
      setHobbies(list)
      setValues((v) => ({ ...v, hobbyId: v.hobbyId || pick }))
    })()
    return () => {
      cancelled = true
    }
  }, [hobbyParam])

  const canSave = !saving && values.name.trim() !== '' && values.hobbyId !== ''

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      const keep = files.filter(
        (f) => !isLargeVideo(f.size) || window.confirm(`${f.name} is ${formatBytes(f.size)}. Save it anyway?`),
      )
      const move = await createMove({ ...values, name: values.name.trim() })
      let notice: string | undefined
      for (const file of keep) {
        try {
          await addVideo(move.id, file, file.name)
        } catch (err) {
          notice =
            err instanceof StorageFullError ? err.message : `Could not save ${file.name}`
          if (err instanceof StorageFullError) break
        }
      }
      navigate(`/moves/${move.id}`, { replace: true, state: notice ? { notice } : undefined })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this move')
      setSaving(false)
    }
  }

  if (!hobbies) return <p className="loading">Loading…</p>

  return (
    <form className="move-page" onSubmit={onSubmit}>
      <header>
        <h1>New move</h1>
        <p className="page-subtitle">Only the name is required — add the rest later.</p>
      </header>
      <MoveForm
        values={values}
        hobbies={hobbies}
        autoFocusName
        onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
      />
      <div className="form-card card">
        <label className="field">
          <span>Videos</span>
          <input
            type="file"
            accept="video/*"
            multiple
            className="file-input"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </label>
        {files.length > 0 && (
          <ul className="file-list">
            {files.map((f) => (
              <li key={f.name + f.size}>
                <Film size={16} aria-hidden="true" />
                <span className="file-list__name">{f.name}</span>
                <span className="muted">{formatBytes(f.size)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="save-bar">
        <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={!canSave}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}
