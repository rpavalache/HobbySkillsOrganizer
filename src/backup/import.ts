import { db } from '../data/db'
import type { VideoRecord } from '../data/types'
import { BACKUP_SCHEMA_VERSION, type BackupData } from './format'
import { listZipEntries, readEntryBlob, type ZipEntry } from './zipReader'

export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

const NOT_A_BACKUP = 'This file is not a Hobby Skills backup'
const NEWER_VERSION = 'This backup was made by a newer version of the app'
const DIFFERENT_BACKUPS = 'These files come from different backups'

const RECORD_ARRAYS = ['hobbies', 'categories', 'moves', 'paths', 'videos'] as const

function isRecordArray(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { id?: unknown }).id === 'string',
    )
  )
}

function validateData(raw: unknown): BackupData {
  if (typeof raw !== 'object' || raw === null) throw new BackupError(NOT_A_BACKUP)
  const obj = raw as Record<string, unknown>
  if (typeof obj.schemaVersion !== 'number') throw new BackupError(NOT_A_BACKUP)
  if (obj.schemaVersion !== BACKUP_SCHEMA_VERSION) throw new BackupError(NEWER_VERSION)
  if (typeof obj.exportId !== 'string') throw new BackupError(NOT_A_BACKUP)
  for (const key of RECORD_ARRAYS) {
    if (!isRecordArray(obj[key])) throw new BackupError(NOT_A_BACKUP)
  }
  return raw as BackupData
}

interface ParsedFile {
  file: File
  entries: ZipEntry[]
  data: BackupData
}

async function parseFile(file: File): Promise<ParsedFile> {
  let entries: ZipEntry[]
  let raw: unknown
  try {
    entries = await listZipEntries(file)
    const dataEntry = entries.find((e) => e.name === 'data.json')
    if (!dataEntry) throw new Error('No data.json')
    raw = JSON.parse(await (await readEntryBlob(file, dataEntry)).text())
  } catch {
    throw new BackupError(NOT_A_BACKUP)
  }
  return { file, entries, data: validateData(raw) }
}

function videoIdOf(entryName: string): string | null {
  const match = /^videos\/([^/]+)$/.exec(entryName)
  if (!match) return null
  const base = match[1]
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(0, dot) : base
}

export async function readBackupFiles(
  files: File[],
): Promise<{ data: BackupData; videoFiles: Map<string, Blob> }> {
  if (files.length === 0) throw new BackupError(NOT_A_BACKUP)
  const parsed: ParsedFile[] = []
  for (const file of files) parsed.push(await parseFile(file))

  const exportId = parsed[0].data.exportId
  if (parsed.some((p) => p.data.exportId !== exportId)) throw new BackupError(DIFFERENT_BACKUPS)

  const data = parsed[0].data
  const mimeById = new Map(data.videos.map((v) => [v.id, v.mimeType]))
  const videoFiles = new Map<string, Blob>()
  try {
    for (const { file, entries } of parsed) {
      for (const entry of entries) {
        const id = videoIdOf(entry.name)
        if (!id) continue
        videoFiles.set(id, await readEntryBlob(file, entry, mimeById.get(id) ?? ''))
      }
    }
  } catch {
    throw new BackupError(NOT_A_BACKUP)
  }
  return { data, videoFiles }
}

export interface ImportSummary {
  hobbies: number
  moves: number
  paths: number
  videosAdded: number
  videosKept: number
  videosMissing: number
  videosDeleted: number
}

// Every video the backup refers to: its own metadata plus any id a move points to,
// so a device video still linked from a restored move is never deleted.
function referencedVideoIds(data: BackupData): Set<string> {
  return new Set([...data.videos.map((v) => v.id), ...data.moves.flatMap((m) => m.videoIds)])
}

export function summarizeImport(
  data: BackupData,
  incomingVideoIds: Set<string>,
  deviceVideoIds: Set<string>,
): ImportSummary {
  let videosAdded = 0
  let videosKept = 0
  let videosMissing = 0
  for (const v of data.videos) {
    if (incomingVideoIds.has(v.id)) videosAdded++
    else if (deviceVideoIds.has(v.id)) videosKept++
    else videosMissing++
  }
  const referenced = referencedVideoIds(data)
  let videosDeleted = 0
  for (const id of deviceVideoIds) if (!referenced.has(id)) videosDeleted++
  return {
    hobbies: data.hobbies.length,
    moves: data.moves.length,
    paths: data.paths.length,
    videosAdded,
    videosKept,
    videosMissing,
    videosDeleted,
  }
}

export async function applyImport(data: BackupData, videoFiles: Map<string, Blob>): Promise<void> {
  // 1. Incoming videos, one at a time (each its own write) to bound memory on iOS.
  for (const v of data.videos) {
    const blob = videoFiles.get(v.id)
    if (!blob) continue
    const record: VideoRecord = {
      id: v.id,
      moveId: v.moveId,
      blob,
      mimeType: v.mimeType,
      fileName: v.fileName,
      sizeBytes: v.sizeBytes,
      createdAt: v.createdAt,
    }
    await db.videos.put(record)
  }

  // 2. Replace all records atomically.
  await db.transaction('rw', [db.hobbies, db.categories, db.moves, db.paths], async () => {
    await Promise.all([db.hobbies.clear(), db.categories.clear(), db.moves.clear(), db.paths.clear()])
    await db.hobbies.bulkAdd(data.hobbies)
    await db.categories.bulkAdd(data.categories)
    await db.moves.bulkAdd(data.moves)
    await db.paths.bulkAdd(data.paths)
  })

  // 3. Drop device videos the backup does not reference.
  const referenced = referencedVideoIds(data)
  const deviceIds = await db.videos.toCollection().primaryKeys()
  await db.videos.bulkDelete(deviceIds.filter((id) => !referenced.has(id)))
}
