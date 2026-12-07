import type { Category, Hobby, LearningPath, Move, VideoMeta } from '../data/types'

export const BACKUP_SCHEMA_VERSION = 1
export const PART_MAX_BYTES = 500 * 1024 * 1024

export interface BackupData {
  schemaVersion: 1
  exportId: string
  exportedAt: number
  hobbies: Hobby[]
  categories: Category[]
  moves: Move[]
  paths: LearningPath[]
  videos: VideoMeta[]
}

export function videoEntryName(v: VideoMeta): string {
  const dot = v.fileName.lastIndexOf('.')
  const ext = dot >= 0 ? v.fileName.slice(dot).toLowerCase() : '.mp4'
  return `videos/${v.id}${ext}`
}
