import { db } from './db'
import type { Category, Hobby } from './types'

export const SEED: { name: string; categories: string[] }[] = [
  {
    name: 'Salsa',
    categories: ['Close position', 'Open position', 'Shines / footwork', 'Turns & spins', 'Styling'],
  },
  {
    name: 'Bachata',
    categories: ['Close position', 'Open position', 'Footwork', 'Turns', 'Sensual / body movement'],
  },
  {
    name: 'MMA',
    categories: ['Striking', 'Clinch', 'Takedowns', 'Ground & pound', 'Defense'],
  },
  {
    name: 'BJJ',
    categories: ['Guard', 'Half guard', 'Mount', 'Side control', 'Back', 'Takedowns', 'Submissions', 'Escapes'],
  },
]

export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', [db.hobbies, db.categories], async () => {
    if ((await db.hobbies.count()) > 0) return
    const now = Date.now()
    const hobbies: Hobby[] = []
    const categories: Category[] = []
    SEED.forEach((s, i) => {
      const hobby: Hobby = { id: crypto.randomUUID(), name: s.name, order: i, createdAt: now }
      hobbies.push(hobby)
      s.categories.forEach((name, order) =>
        categories.push({ id: crypto.randomUUID(), hobbyId: hobby.id, name, order }),
      )
    })
    await db.hobbies.bulkAdd(hobbies)
    await db.categories.bulkAdd(categories)
  })
}
