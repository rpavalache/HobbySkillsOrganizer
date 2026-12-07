// @vitest-environment node
import { beforeEach, it, expect } from 'vitest'
import { db } from './db'
import { ensureSeeded } from './seed'
import { addHobby, addCategory, deleteCategory, deleteHobby, reorderHobbies } from './hobbies'
import { resetDb } from '../test/resetDb'

beforeEach(resetDb)

it('seeds four hobbies once', async () => {
  await ensureSeeded()
  await ensureSeeded()
  expect((await db.hobbies.orderBy('order').toArray()).map((h) => h.name)).toEqual([
    'Salsa',
    'Bachata',
    'MMA',
    'BJJ',
  ])
  const bjj = (await db.hobbies.toArray()).find((h) => h.name === 'BJJ')!
  expect(await db.categories.where({ hobbyId: bjj.id }).count()).toBe(8)
})

it('rejects blank names', async () => {
  await expect(addHobby('   ')).rejects.toThrow('Name is required')
})

it('deleting a category uncategorizes its moves', async () => {
  const h = await addHobby('Kizomba')
  const c = await addCategory(h.id, 'Close')
  await db.moves.add({
    id: 'm1',
    hobbyId: h.id,
    categoryId: c.id,
    name: 'Saida',
    level: null,
    status: 'learning',
    notes: '',
    videoIds: [],
    createdAt: 1,
    updatedAt: 1,
  })
  await deleteCategory(c.id)
  expect((await db.moves.get('m1'))!.categoryId).toBeNull()
})

it('deleting a hobby removes its categories, moves, videos and paths', async () => {
  const h = await addHobby('Kizomba')
  const other = await addHobby('Zouk')
  const c = await addCategory(h.id, 'Close')
  const oc = await addCategory(other.id, 'Open')
  const move = (id: string, hobbyId: string, categoryId: string) => ({
    id,
    hobbyId,
    categoryId,
    name: id,
    level: null,
    status: 'learning' as const,
    notes: '',
    videoIds: [],
    createdAt: 1,
    updatedAt: 1,
  })
  const video = (id: string, moveId: string) => ({
    id,
    moveId,
    blob: new Blob(['x']),
    mimeType: 'video/mp4',
    fileName: `${id}.mp4`,
    sizeBytes: 1,
    createdAt: 1,
  })
  const path = (id: string, hobbyId: string) => ({
    id,
    hobbyId,
    name: id,
    description: '',
    steps: [],
    createdAt: 1,
    updatedAt: 1,
  })
  await db.moves.bulkAdd([move('m1', h.id, c.id), move('m2', other.id, oc.id)])
  await db.videos.bulkAdd([video('v1', 'm1'), video('v2', 'm2')])
  await db.paths.bulkAdd([path('p1', h.id), path('p2', other.id)])

  await deleteHobby(h.id)

  expect(await db.hobbies.get(h.id)).toBeUndefined()
  expect(await db.categories.where({ hobbyId: h.id }).count()).toBe(0)
  expect(await db.moves.where({ hobbyId: h.id }).count()).toBe(0)
  expect(await db.paths.where({ hobbyId: h.id }).count()).toBe(0)
  expect(await db.videos.get('v1')).toBeUndefined()
  // other hobby untouched
  expect(await db.hobbies.get(other.id)).toBeDefined()
  expect(await db.categories.where({ hobbyId: other.id }).count()).toBe(1)
  expect(await db.moves.get('m2')).toBeDefined()
  expect(await db.videos.get('v2')).toBeDefined()
  expect(await db.paths.get('p2')).toBeDefined()
})

it('reorderHobbies sets order to array index', async () => {
  const a = await addHobby('A')
  const b = await addHobby('B')
  const c = await addHobby('C')
  await reorderHobbies([c.id, a.id, b.id])
  expect((await db.hobbies.orderBy('order').toArray()).map((h) => h.name)).toEqual(['C', 'A', 'B'])
})
