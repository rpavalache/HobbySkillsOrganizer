export type Level = 'basic' | 'intermediate' | 'advanced'
export type Status = 'to_learn' | 'learning' | 'learned'

export const LEVELS: Level[] = ['basic', 'intermediate', 'advanced']
export const STATUSES: Status[] = ['to_learn', 'learning', 'learned']

export const LEVEL_LABEL: Record<Level, string> = {
  basic: 'Basic',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

export const STATUS_LABEL: Record<Status, string> = {
  to_learn: 'To learn',
  learning: 'Learning',
  learned: 'Learned',
}

export interface Hobby {
  id: string
  name: string
  order: number
  createdAt: number
}

export interface Category {
  id: string
  hobbyId: string
  name: string
  order: number
}

export interface Move {
  id: string
  hobbyId: string
  categoryId: string | null
  name: string
  level: Level | null
  status: Status
  notes: string
  videoIds: string[]
  createdAt: number
  updatedAt: number
}

export interface VideoRecord {
  id: string
  moveId: string
  blob: Blob
  mimeType: string
  fileName: string
  sizeBytes: number
  createdAt: number
}

export type VideoMeta = Omit<VideoRecord, 'blob'>

export interface LearningPath {
  id: string
  hobbyId: string
  name: string
  description: string
  steps: string[]
  createdAt: number
  updatedAt: number
}
