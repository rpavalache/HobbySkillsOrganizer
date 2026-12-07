// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { resetDb } from '../test/resetDb'
import { createMove } from './moves'
import { addVideo, deleteVideo, getVideo, isLargeVideo, isQuotaError, StorageFullError } from './videos'
import { getStorageInfo } from './storage'

beforeEach(resetDb)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('videos', () => {
  it('addVideo stores the blob and links it to the move', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    const v = await addVideo(m.id, new Blob(['abc'], { type: 'video/mp4' }), 'a.mp4')
    expect(v).toMatchObject({ moveId: m.id, mimeType: 'video/mp4', fileName: 'a.mp4', sizeBytes: 3 })
    expect((await db.moves.get(m.id))!.videoIds).toEqual([v.id])
    expect((await getVideo(v.id))!.fileName).toBe('a.mp4')
  })

  it('falls back to a generic mime type', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    const v = await addVideo(m.id, new Blob(['abc']), 'a.bin')
    expect(v.mimeType).toBe('application/octet-stream')
  })

  it('throws and writes nothing when the move is missing', async () => {
    await expect(addVideo('nope', new Blob(['x']), 'x.mov')).rejects.toThrow('Move not found')
    expect(await db.videos.count()).toBe(0)
  })

  it('quota errors leave the move unchanged', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    vi.spyOn(db.videos, 'add').mockRejectedValueOnce(
      Object.assign(new Error('full'), { name: 'QuotaExceededError' }),
    )
    await expect(addVideo(m.id, new Blob(['x']), 'x.mov')).rejects.toBeInstanceOf(StorageFullError)
    expect((await db.moves.get(m.id))!.videoIds).toEqual([])
    expect(await db.videos.count()).toBe(0)
  })

  it('other errors are rethrown unchanged', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    const boom = new Error('boom')
    vi.spyOn(db.videos, 'add').mockRejectedValueOnce(boom)
    await expect(addVideo(m.id, new Blob(['x']), 'x.mov')).rejects.toBe(boom)
  })

  it('deleteVideo removes the record and the link', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    const v = await addVideo(m.id, new Blob(['abc']), 'a.mp4')
    await deleteVideo(v.id)
    expect(await getVideo(v.id)).toBeUndefined()
    expect((await db.moves.get(m.id))!.videoIds).toEqual([])
  })

  it('isLargeVideo uses 300 MB', () => {
    expect(isLargeVideo(300 * 1024 * 1024)).toBe(false)
    expect(isLargeVideo(300 * 1024 * 1024 + 1)).toBe(true)
  })
})

describe('getStorageInfo', () => {
  it('sums video bytes and reads the storage API', async () => {
    const m = await createMove({ hobbyId: 'h', name: 'A' })
    await addVideo(m.id, new Blob(['abc']), 'a.mp4')
    await addVideo(m.id, new Blob(['de']), 'b.mp4')
    vi.stubGlobal('navigator', {
      storage: {
        estimate: async () => ({ usage: 10, quota: 100 }),
        persisted: async () => true,
        persist: async () => true,
      },
    })
    expect(await getStorageInfo()).toEqual({ usage: 10, quota: 100, persisted: true, videoBytes: 5 })
  })

  it('falls back when the storage API is missing', async () => {
    vi.stubGlobal('navigator', {})
    expect(await getStorageInfo()).toEqual({ usage: null, quota: null, persisted: false, videoBytes: 0 })
  })
})

it('isQuotaError detects a nested QuotaExceededError', () => {
  expect(isQuotaError({ name: 'DexieError', inner: { name: 'QuotaExceededError' } })).toBe(true)
})
