// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { resetDb } from '../test/resetDb'
import { createMove } from './moves'
import {
  addNewMoveStep,
  addStep,
  createPath,
  deletePath,
  moveStep,
  removeStep,
  updatePath,
} from './paths'

beforeEach(resetDb)

describe('paths', () => {
  it('createPath trims the name and starts empty', async () => {
    const p = await createPath('h', ' Basics ')
    expect(p).toMatchObject({ hobbyId: 'h', name: 'Basics', description: '', steps: [] })
    expect(await db.paths.get(p.id)).toEqual(p)
    await expect(createPath('h', ' ')).rejects.toThrow('Name is required')
  })

  it('updatePath patches and bumps updatedAt; deletePath removes', async () => {
    const p = await createPath('h', 'P')
    await db.paths.update(p.id, { updatedAt: 0 })
    await updatePath(p.id, { name: ' Q ', description: 'd' })
    const got = (await db.paths.get(p.id))!
    expect(got).toMatchObject({ name: 'Q', description: 'd' })
    expect(got.updatedAt).toBeGreaterThan(0)
    await expect(updatePath(p.id, { name: '' })).rejects.toThrow('Name is required')
    await deletePath(p.id)
    expect(await db.paths.get(p.id)).toBeUndefined()
  })

  it('addNewMoveStep creates a to_learn move', async () => {
    const p = await createPath('h', 'P')
    const m = await addNewMoveStep(p.id, { name: 'Body wave', level: 'intermediate' })
    expect(m.status).toBe('to_learn')
    expect(m).toMatchObject({ hobbyId: 'h', level: 'intermediate' })
    expect(await db.moves.get(m.id)).toBeDefined()
    expect((await db.paths.get(p.id))!.steps).toEqual([m.id])
    await expect(addNewMoveStep(p.id, { name: ' ', level: null })).rejects.toThrow('Name is required')
  })

  it('moveStep reorders, removeStep keeps the move, addStep ignores duplicates', async () => {
    const [a, b, c] = [
      await createMove({ hobbyId: 'h', name: 'A' }),
      await createMove({ hobbyId: 'h', name: 'B' }),
      await createMove({ hobbyId: 'h', name: 'C' }),
    ]
    const p = await createPath('h', 'P')
    await addStep(p.id, a.id)
    await addStep(p.id, a.id)
    expect((await db.paths.get(p.id))!.steps).toEqual([a.id])
    await addStep(p.id, b.id)
    await addStep(p.id, c.id)

    await moveStep(p.id, 0, 2)
    expect((await db.paths.get(p.id))!.steps).toEqual([b.id, c.id, a.id])

    await moveStep(p.id, 5, 0)
    await moveStep(p.id, 0, -1)
    expect((await db.paths.get(p.id))!.steps).toEqual([b.id, c.id, a.id])

    await removeStep(p.id, b.id)
    expect((await db.paths.get(p.id))!.steps).toEqual([c.id, a.id])
    expect(await db.moves.get(b.id)).toBeDefined()
  })
})
