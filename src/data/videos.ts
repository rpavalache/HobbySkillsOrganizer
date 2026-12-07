import { db } from './db'
import { requestPersistentStorage } from './storage'
import type { VideoRecord } from './types'

export const LARGE_VIDEO_BYTES = 300 * 1024 * 1024

export function isLargeVideo(sizeBytes: number): boolean {
  return sizeBytes > LARGE_VIDEO_BYTES
}

export class StorageFullError extends Error {
  constructor() {
    super('Not enough storage to save this video')
    this.name = 'StorageFullError'
  }
}

export function isQuotaError(err: unknown): boolean {
  const e = err as { name?: string; inner?: { name?: string } } | null
  return e?.name === 'QuotaExceededError' || e?.inner?.name === 'QuotaExceededError'
}

export async function addVideo(moveId: string, file: Blob, fileName: string): Promise<VideoRecord> {
  const record: VideoRecord = {
    id: crypto.randomUUID(),
    moveId,
    blob: file,
    mimeType: file.type || 'application/octet-stream',
    fileName,
    sizeBytes: file.size,
    createdAt: Date.now(),
  }
  try {
    await db.transaction('rw', db.videos, db.moves, async () => {
      const move = await db.moves.get(moveId)
      if (!move) throw new Error('Move not found')
      await db.videos.add(record)
      await db.moves.update(moveId, {
        videoIds: [...move.videoIds, record.id],
        updatedAt: Date.now(),
      })
    })
  } catch (err) {
    if (isQuotaError(err)) throw new StorageFullError()
    throw err
  }
  void requestPersistentStorage().catch(() => {})
  return record
}

export async function deleteVideo(id: string): Promise<void> {
  await db.transaction('rw', db.videos, db.moves, async () => {
    const video = await db.videos.get(id)
    if (!video) return
    await db.videos.delete(id)
    const move = await db.moves.get(video.moveId)
    if (move) {
      await db.moves.update(move.id, {
        videoIds: move.videoIds.filter((v) => v !== id),
        updatedAt: Date.now(),
      })
    }
  })
}

export function getVideo(id: string): Promise<VideoRecord | undefined> {
  return db.videos.get(id)
}
