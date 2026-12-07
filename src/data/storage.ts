import { db } from './db'

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  return navigator.storage.persist()
}

export interface StorageInfo {
  usage: number | null
  quota: number | null
  persisted: boolean
  videoBytes: number
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const storage = typeof navigator === 'undefined' ? undefined : navigator.storage
  const estimate = storage?.estimate ? await storage.estimate() : undefined
  const persisted = storage?.persisted ? await storage.persisted() : false
  let videoBytes = 0
  await db.videos.each((v) => {
    videoBytes += v.sizeBytes
  })
  return {
    usage: estimate?.usage ?? null,
    quota: estimate?.quota ?? null,
    persisted,
    videoBytes,
  }
}
