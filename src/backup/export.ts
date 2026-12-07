import { Zip, ZipPassThrough } from 'fflate'
import { db } from '../data/db'
import { getMeta, setMeta } from '../data/meta'
import type { VideoMeta } from '../data/types'
import { PART_MAX_BYTES, videoEntryName, type BackupData } from './format'
import { planParts } from './parts'

const DAY_MS = 86_400_000

function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export async function buildBackupData(): Promise<BackupData> {
  // One read transaction so the snapshot is consistent across tables.
  const [hobbies, categories, moves, paths, videoRecords] = await db.transaction(
    'r',
    [db.hobbies, db.categories, db.moves, db.paths, db.videos],
    () =>
      Promise.all([
        db.hobbies.toArray(),
        db.categories.toArray(),
        db.moves.toArray(),
        db.paths.toArray(),
        db.videos.toArray(),
      ]),
  )
  const videos: VideoMeta[] = videoRecords.map(({ blob: _blob, ...meta }) => meta)
  return {
    schemaVersion: 1,
    exportId: crypto.randomUUID(),
    exportedAt: Date.now(),
    hobbies,
    categories,
    moves,
    paths,
    videos,
  }
}

interface VideoSource {
  entryName: string
  getBlob: () => Promise<Blob>
}

async function zipToFile(
  name: string,
  dataJson: string,
  videos: VideoSource[],
): Promise<File> {
  const chunks: Uint8Array[] = []
  let failure: Error | null = null
  const zip = new Zip((err, chunk) => {
    if (err) failure = err
    else chunks.push(chunk)
  })

  const json = new ZipPassThrough('data.json')
  zip.add(json)
  json.push(new TextEncoder().encode(dataJson), true)

  for (const v of videos) {
    const blob = await v.getBlob()
    const entry = new ZipPassThrough(v.entryName)
    zip.add(entry)
    const reader = blob.stream().getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        entry.push(new Uint8Array(0), true)
        break
      }
      entry.push(value)
    }
    if (failure) throw failure
  }
  zip.end()
  if (failure) throw failure
  return new File(chunks as BlobPart[], name, { type: 'application/zip' })
}

export async function exportDataOnly(): Promise<File> {
  const data = await buildBackupData()
  return zipToFile(`hobby-skills-${localDate()}-data.zip`, JSON.stringify(data), [])
}

export async function prepareFullExport(
  maxBytes = PART_MAX_BYTES,
): Promise<{ total: number; buildPart(index: number): Promise<File> }> {
  const data = await buildBackupData()
  const dataJson = JSON.stringify(data)
  const byId = new Map(data.videos.map((v) => [v.id, v]))
  const parts = planParts(data.videos, maxBytes)
  const total = parts.length
  const date = localDate()
  return {
    total,
    async buildPart(index: number): Promise<File> {
      if (!Number.isInteger(index) || index < 0 || index >= total) {
        throw new RangeError(`Part index ${index} out of range`)
      }
      const sources: VideoSource[] = parts[index].map((id) => {
        const meta = byId.get(id)!
        return {
          entryName: videoEntryName(meta),
          getBlob: async () => {
            const rec = await db.videos.get(id)
            if (!rec) throw new Error(`Video ${id} is missing`)
            return rec.blob
          },
        }
      })
      return zipToFile(
        `hobby-skills-${date}-part${index + 1}of${total}.zip`,
        dataJson,
        sources,
      )
    },
  }
}

export async function markExported(): Promise<void> {
  await setMeta('lastExportAt', Date.now())
}

export function getLastExportAt(): Promise<number | undefined> {
  return getMeta<number>('lastExportAt')
}

export function needsBackupReminder(lastExportAt: number | undefined, now: number): boolean {
  return lastExportAt === undefined || now - lastExportAt > 30 * DAY_MS
}
