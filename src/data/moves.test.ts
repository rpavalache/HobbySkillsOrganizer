// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { getMeta } from './meta'
import { resetDb } from '../test/resetDb'
import { createMove, deleteMove, nextStatus, updateMove } from './moves'
import { addStep, createPath } from './paths'

beforeEach(resetDb)

describe('moves', () => {
  it('createMove defaults to learning and remembers the hobby', async () => {
    const m = await createMove({ hobbyId: 'h1', name: ' Hip roll ' })
    expect(m).toMatchObject({
      name: 'Hip roll',
      status: 'learning',
      categoryId: null,
      level: null,
      notes: '',
      videoIds: [],
    })
    expect(await getMeta('lastHobbyId')).toBe('h1')
    expect(await db.moves.get(m.id)).toEqual(m)
  })

  it('createMove rejects a blank name', async () => {
    await expect(createMove({ hobbyId: 'h1', name: '  ' })).rejects.toThrow('Name is required')
  })

  it('nextStatus cycles', () => {
    expect([nextStatus('to_learn'), nextStatus('learning'), nextStatus('learned')]).toEqual([
      'learning',
      'learned',
      'to_learn',
    ])
  })

  it('updateMove patches, trims name and bumps updatedAt', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    await db.moves.update(m.id, { updatedAt: 0 })
    await updateMove(m.id, { name: ' B ', status: 'learned' })
    const got = (await db.moves.get(m.id))!
    expect(got).toMatchObject({ name: 'B', status: 'learned' })
    expect(got.updatedAt).toBeGreaterThan(0)
    await expect(updateMove(m.id, { name: ' ' })).rejects.toThrow('Name is required')
  })

  it('updateMove resets categoryId when hobbyId changes without categoryId', async () => {
    const m = await createMove({ hobbyId: 'h1', name: 'A', categoryId: 'c1' })
    await updateMove(m.id, { hobbyId: 'h2' })
    expect(await db.moves.get(m.id)).toMatchObject({ hobbyId: 'h2', categoryId: null })

    await updateMove(m.id, { hobbyId: 'h3', categoryId: 'c3' })
    expect(await db.moves.get(m.id)).toMatchObject({ hobbyId: 'h3', categoryId: 'c3' })

    await updateMove(m.id, { hobbyId: 'h3' })
    expect((await db.moves.get(m.id))!.categoryId).toBe('c3')
  })

  it('deleteMove removes it from all paths and deletes its videos', async () => {
    const a = await createMove({ hobbyId: 'h', name: 'A' })
    const b = await createMove({ hobbyId: 'h', name: 'B' })
    const p1 = await createPath('h', 'P1')
    const p2 = await createPath('h', 'P2')
    for (const p of [p1, p2]) {
      await addStep(p.id, a.id)
      await addStep(p.id, b.id)
    }
    const video = (moveId: string, id: string) => ({
      id,
      moveId,
      blob: new Blob(['x']),
      mimeType: 'video/mp4',
      fileName: `${id}.mp4`,
      sizeBytes: 1,
      createdAt: 1,
    })
    await db.videos.bulkAdd([video(a.id, 'va'), video(b.id, 'vb')])
    await db.paths.update(p1.id, { updatedAt: 0 })

    await deleteMove(a.id)

    expect(await db.moves.get(a.id)).toBeUndefined()
    expect((await db.paths.get(p1.id))!.steps).toEqual([b.id])
    expect((await db.paths.get(p2.id))!.steps).toEqual([b.id])
    expect((await db.paths.get(p1.id))!.updatedAt).toBeGreaterThan(0)
    expect(await db.videos.get('va')).toBeUndefined()
    expect(await db.videos.get('vb')).toBeDefined()
  })
})
