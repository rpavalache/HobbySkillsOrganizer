import Dexie, { type Table } from 'dexie'
import type { Category, Hobby, LearningPath, Move, VideoRecord } from './types'

export class AppDB extends Dexie {
  hobbies!: Table<Hobby, string>
  categories!: Table<Category, string>
  moves!: Table<Move, string>
  videos!: Table<VideoRecord, string>
  paths!: Table<LearningPath, string>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      hobbies: 'id, order',
      categories: 'id, hobbyId',
      moves: 'id, hobbyId, categoryId, status, updatedAt',
      videos: 'id, moveId',
      paths: 'id, hobbyId, updatedAt',
      meta: 'key',
    })
  }
}

export const db = new AppDB('hobby-skills')
