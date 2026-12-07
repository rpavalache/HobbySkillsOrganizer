import { db } from './db'
import { requireName } from './validate'
import type { Category, Hobby } from './types'

function nextOrder(items: { order: number }[]): number {
  return items.reduce((max, i) => Math.max(max, i.order), -1) + 1
}

export async function addHobby(name: string): Promise<Hobby> {
  const clean = requireName(name)
  return db.transaction('rw', db.hobbies, async () => {
    const hobby: Hobby = {
      id: crypto.randomUUID(),
      name: clean,
      order: nextOrder(await db.hobbies.toArray()),
      createdAt: Date.now(),
    }
    await db.hobbies.add(hobby)
    return hobby
  })
}

export async function renameHobby(id: string, name: string): Promise<void> {
  await db.hobbies.update(id, { name: requireName(name) })
}

export async function reorderHobbies(ids: string[]): Promise<void> {
  await db.transaction('rw', db.hobbies, async () => {
    await Promise.all(ids.map((id, order) => db.hobbies.update(id, { order })))
  })
}

export async function deleteHobby(id: string): Promise<void> {
  await db.transaction('rw', [db.hobbies, db.categories, db.moves, db.videos, db.paths], async () => {
    const moveIds = (await db.moves.where({ hobbyId: id }).primaryKeys()) as string[]
    await db.videos.where('moveId').anyOf(moveIds).delete()
    await db.moves.where({ hobbyId: id }).delete()
    await db.categories.where({ hobbyId: id }).delete()
    await db.paths.where({ hobbyId: id }).delete()
    await db.hobbies.delete(id)
  })
}

export async function addCategory(hobbyId: string, name: string): Promise<Category> {
  const clean = requireName(name)
  return db.transaction('rw', db.categories, async () => {
    const category: Category = {
      id: crypto.randomUUID(),
      hobbyId,
      name: clean,
      order: nextOrder(await db.categories.where({ hobbyId }).toArray()),
    }
    await db.categories.add(category)
    return category
  })
}

export async function renameCategory(id: string, name: string): Promise<void> {
  await db.categories.update(id, { name: requireName(name) })
}

export async function reorderCategories(hobbyId: string, ids: string[]): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    await Promise.all(
      ids.map((id, order) => db.categories.where({ id, hobbyId }).modify({ order })),
    )
  })
}

export async function deleteCategory(id: string): Promise<void> {
  await db.transaction('rw', [db.categories, db.moves], async () => {
    await db.moves.where({ categoryId: id }).modify({ categoryId: null })
    await db.categories.delete(id)
  })
}
