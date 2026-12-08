import { useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db'
import { isQuotaError } from '../../data/videos'
import {
  exportDataOnly,
  getLastExportAt,
  markExported,
  needsBackupReminder,
  prepareFullExport,
} from '../../backup/export'
import {
  applyImport,
  BackupError,
  readBackupFiles,
  summarizeImport,
  type ImportSummary,
} from '../../backup/import'
import { saveFile } from '../../backup/share'
import { Archive, CloudUpload, Download, Upload } from 'lucide-react'
import type { BackupData } from '../../backup/format'

type FullJob = Awaited<ReturnType<typeof prepareFullExport>>

type Phase =
  | { kind: 'idle' }
  | { kind: 'preparing'; label: string }
  | { kind: 'ready'; file: File; buttonLabel: string; part: number }
  | { kind: 'done'; message: string }

interface Pending {
  data: BackupData
  videoFiles: Map<string, Blob>
  summary: ImportSummary
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function isAbort(err: unknown): boolean {
  return (err as { name?: string } | null)?.name === 'AbortError'
}

export function BackupSection() {
  const lastExportAt = useLiveQuery(async () => ({ at: await getLastExportAt(), now: Date.now() }), [])
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [error, setError] = useState('')
  const job = useRef<FullJob | null>(null)
  const saving = useRef(false)

  const [pending, setPending] = useState<Pending | null>(null)
  const [restoreError, setRestoreError] = useState('')
  const [restoreOk, setRestoreOk] = useState(false)
  const [restoring, setRestoring] = useState(false)

  const busy = phase.kind === 'preparing' || phase.kind === 'ready'
  const locked = busy || restoring || pending !== null

  async function startDataOnly() {
    setError('')
    setPhase({ kind: 'preparing', label: 'Preparing backup…' })
    try {
      const file = await exportDataOnly()
      setPhase({ kind: 'ready', file, buttonLabel: 'Save backup file', part: -1 })
    } catch (err) {
      setPhase({ kind: 'idle' })
      setError(messageOf(err))
    }
  }

  async function buildPart(index: number, full: FullJob) {
    setPhase({ kind: 'preparing', label: `Preparing part ${index + 1} of ${full.total}…` })
    try {
      const file = await full.buildPart(index)
      setPhase({
        kind: 'ready',
        file,
        buttonLabel: `Save part ${index + 1} of ${full.total}`,
        part: index,
      })
    } catch (err) {
      job.current = null
      setPhase({ kind: 'idle' })
      setError(messageOf(err))
    }
  }

  async function startFull() {
    setError('')
    setPhase({ kind: 'preparing', label: 'Preparing backup…' })
    try {
      const full = await prepareFullExport()
      job.current = full
      await buildPart(0, full)
    } catch (err) {
      setPhase({ kind: 'idle' })
      setError(messageOf(err))
    }
  }

  function onSaveClick() {
    if (phase.kind !== 'ready' || saving.current) return
    const { file, part } = phase
    // Must be the first thing in the click handler: iOS expires the gesture quickly.
    const handedOff = saveFile(file)
    saving.current = true
    void finishSave(handedOff, part)
  }

  async function finishSave(handedOff: Promise<void>, part: number) {
    try {
      await handedOff
    } catch (err) {
      saving.current = false
      setError(isAbort(err) ? 'Not saved — tap Save again' : messageOf(err))
      return
    }
    setError('')
    try {
      const full = job.current
      if (part < 0) {
        await markExported()
        setPhase({ kind: 'done', message: 'Backup complete' })
      } else if (!full) {
        setPhase({ kind: 'idle' })
        setError('Backup interrupted — start again')
      } else if (part === full.total - 1) {
        await markExported()
        job.current = null
        setPhase({ kind: 'done', message: `Backup complete (${full.total} parts)` })
      } else {
        setPhase({ kind: 'preparing', label: `Preparing part ${part + 2} of ${full.total}…` })
        await buildPart(part + 1, full)
      }
    } catch (err) {
      setPhase({ kind: 'idle' })
      setError(messageOf(err))
    } finally {
      saving.current = false
    }
  }

  async function onPickFiles(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length === 0) return
    setRestoreError('')
    setRestoreOk(false)
    setPending(null)
    try {
      const { data, videoFiles } = await readBackupFiles(files)
      const deviceIds = new Set((await db.videos.toCollection().primaryKeys()) as string[])
      setPending({ data, videoFiles, summary: summarizeImport(data, new Set(videoFiles.keys()), deviceIds) })
    } catch (err) {
      setRestoreError(messageOf(err))
    }
  }

  async function confirmRestore() {
    if (!pending) return
    setRestoring(true)
    setRestoreError('')
    try {
      await applyImport(pending.data, pending.videoFiles)
      setPending(null)
      setRestoreOk(true)
    } catch (err) {
      setPending(null)
      if (err instanceof BackupError) setRestoreError(err.message)
      else if (isQuotaError(err)) setRestoreError('Not enough storage to restore this backup')
      else setRestoreError(messageOf(err))
    } finally {
      setRestoring(false)
    }
  }

  const s = pending?.summary
  const last = lastExportAt
    ? lastExportAt.at === undefined
      ? 'never'
      : new Date(lastExportAt.at).toLocaleDateString()
    : null
  const reminder =
    lastExportAt && needsBackupReminder(lastExportAt.at, lastExportAt.now)
      ? lastExportAt.at === undefined
        ? "You haven't backed up yet"
        : "It's been over 30 days — back up now"
      : null

  return (
    <section className="settings-section card">
      <div className="settings-section__head">
        <span className="settings-section__icon" aria-hidden="true">
          <CloudUpload size={20} />
        </span>
        <div>
          <h2>Backup</h2>
          {last !== null && <p className="muted">{`Last backup: ${last}`}</p>}
        </div>
      </div>
      {reminder && <p className="backup-reminder">{reminder}</p>}

      <div className="settings-actions">
        <button type="button" className="btn btn--primary" disabled={locked} onClick={() => void startDataOnly()}>
          <Download size={18} aria-hidden="true" />
          Back up data (no videos)
        </button>
        <button type="button" className="btn" disabled={locked} onClick={() => void startFull()}>
          <Archive size={18} aria-hidden="true" />
          Full backup with videos
        </button>
      </div>

      {phase.kind === 'preparing' && <p role="status" className="notice">{phase.label}</p>}
      {phase.kind === 'ready' && (
        <button type="button" className="btn btn--primary btn--block" onClick={onSaveClick}>
          <Download size={18} aria-hidden="true" />
          {phase.buttonLabel}
        </button>
      )}
      {phase.kind === 'done' && <p role="status" className="notice notice--success">{phase.message}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}

      <div className="settings-divider" />
      <label className="btn restore-btn" aria-disabled={busy || restoring || undefined}>
        <Upload size={18} aria-hidden="true" />
        Restore backup
        <input
          type="file"
          className="sr-text"
          accept=".zip,application/zip"
          multiple
          disabled={busy || restoring}
          onChange={(e) => void onPickFiles(e)}
        />
      </label>
      {restoreError && <p role="alert" className="form-error">{restoreError}</p>}
      {restoreOk && <p role="status" className="notice notice--success">Backup restored</p>}

      {pending && s && (
        <div className="settings-panel" role="dialog" aria-labelledby="restore-title">
          <h3 id="restore-title">Restore backup?</h3>
          <p>
            {`Replace all hobbies, categories, moves and paths with: ${s.hobbies} hobbies, ${s.moves} moves, ${s.paths} paths. Videos: ${s.videosAdded} added, ${s.videosKept} kept, ${s.videosMissing} missing, ${s.videosDeleted} deleted.`}
          </p>
          <div className="settings-actions">
            <button type="button" className="btn btn--danger" disabled={restoring} onClick={() => void confirmRestore()}>
              Replace
            </button>
            <button type="button" className="btn" disabled={restoring} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
