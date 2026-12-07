// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { resetDb } from '../test/resetDb'
import { db } from '../data/db'
import { createMove } from '../data/moves'
import { addVideo } from '../data/videos'
import type { Move, VideoMeta } from '../data/types'
import { exportDataOnly, prepareFullExport } from './export'
import type { BackupData } from './format'
import { applyImport, readBackupFiles, summarizeImport } from './import'

const NOT_BACKUP = 'This file is not a Hobby Skills backup'
const NEWER = 'This backup was made by a newer version of the app'
const DIFFERENT = 'These files come from different backups'

function fileOf(bytes: Uint8Array, name = 'backup.zip'): File {
  return new File([bytes as BlobPart], name, { type: 'application/zip' })
}

function json(value: unknown): Uint8Array {
  return strToU8(JSON.stringify(value))
}

function meta(id: string, moveId = 'm1', fileName = `${id}.mp4`): VideoMeta {
  return { id, moveId, mimeType: 'video/mp4', fileName, sizeBytes: 3, createdAt: 1 }
}

function move(id: string, videoIds: string[]): Move {
  return {
    id,
    hobbyId: 'h1',
    categoryId: null,
    name: `Move ${id}`,
    level: null,
    status: 'learning',
    notes: '',
    videoIds,
    createdAt: 1,
    updatedAt: 1,
  }
}

function backupWith(partial: Partial<BackupData> = {}): BackupData {
  return {
    schemaVersion: 1,
    exportId: 'export-1',
    exportedAt: 1,
    hobbies: [{ id: 'h1', name: 'Salsa', order: 0, createdAt: 1 }],
    categories: [],
    moves: [move('m1', ['v1'])],
    paths: [],
    videos: [],
    ...partial,
  }
}

async function seedDevice() {
  await db.hobbies.add({ id: 'hOld', name: 'Old hobby', order: 0, createdAt: 1 })
  await db.categories.add({ id: 'cOld', hobbyId: 'hOld', name: 'Old cat', order: 0 })
  await db.moves.bulkAdd([move('m1', ['v1']), move('m2', ['v2'])])
  await db.paths.add({
    id: 'pOld',
    hobbyId: 'hOld',
    name: 'Old path',
    description: '',
    steps: ['m1'],
    createdAt: 1,
    updatedAt: 1,
  })
  await db.videos.bulkAdd([
    { ...meta('v1'), blob: new Blob(['one'], { type: 'video/mp4' }) },
    { ...meta('v2', 'm2'), blob: new Blob(['two'], { type: 'video/mp4' }) },
  ])
}

async function counts() {
  return {
    hobbies: await db.hobbies.count(),
    categories: await db.categories.count(),
    moves: await db.moves.count(),
    paths: await db.paths.count(),
    videos: await db.videos.count(),
  }
}

async function videoText(id: string): Promise<string | undefined> {
  const rec = await db.videos.get(id)
  return rec ? new TextDecoder().decode(new Uint8Array(await rec.blob.arrayBuffer())) : undefined
}

beforeEach(resetDb)

describe('readBackupFiles validation', () => {
  beforeEach(seedDevice)

  async function expectRejectsUntouched(files: File[], message: string) {
    const before = await counts()
    await expect(readBackupFiles(files)).rejects.toThrow(message)
    expect(await counts()).toEqual(before)
    expect(await videoText('v1')).toBe('one')
  }

  it('rejects a non-zip file without touching data', async () => {
    await expectRejectsUntouched([new File(['hello'], 'x.zip')], NOT_BACKUP)
  })

  it('rejects an empty file list', async () => {
    await expectRejectsUntouched([], NOT_BACKUP)
  })

  it('rejects a zip without data.json', async () => {
    await expectRejectsUntouched([fileOf(zipSync({ 'other.txt': strToU8('x') }))], NOT_BACKUP)
  })

  it('rejects data.json that is not valid JSON', async () => {
    await expectRejectsUntouched([fileOf(zipSync({ 'data.json': strToU8('{oops') }))], NOT_BACKUP)
  })

  it('rejects data.json with a missing array or exportId', async () => {
    const { moves: _moves, ...noMoves } = backupWith()
    await expectRejectsUntouched([fileOf(zipSync({ 'data.json': json(noMoves) }))], NOT_BACKUP)
    const { exportId: _id, ...noExportId } = backupWith()
    await expectRejectsUntouched([fileOf(zipSync({ 'data.json': json(noExportId) }))], NOT_BACKUP)
  })

  it('rejects schemaVersion 2', async () => {
    const data = { ...backupWith(), schemaVersion: 2 }
    await expectRejectsUntouched([fileOf(zipSync({ 'data.json': json(data) }))], NEWER)
  })

  it('rejects parts from different exports', async () => {
    const a = fileOf(zipSync({ 'data.json': json(backupWith({ exportId: 'a' })) }))
    const b = fileOf(zipSync({ 'data.json': json(backupWith({ exportId: 'b' })) }))
    await expectRejectsUntouched([a, b], DIFFERENT)
  })

  it('rejects when any one of several files is not a backup', async () => {
    const good = fileOf(zipSync({ 'data.json': json(backupWith()) }))
    await expectRejectsUntouched([good, new File(['nope'], 'y.zip')], NOT_BACKUP)
  })
})

describe('readBackupFiles', () => {
  it('maps video entries by id and applies the meta mime type', async () => {
    const data = backupWith({ videos: [meta('v1', 'm1', 'clip.MOV')] })
    data.videos[0].mimeType = 'video/quicktime'
    const zip = zipSync({
      'data.json': json(data),
      'videos/v1.mov': [strToU8('abc'), { level: 0 }],
    })
    const { data: read, videoFiles } = await readBackupFiles([fileOf(zip)])
    expect(read).toEqual(data)
    expect([...videoFiles.keys()]).toEqual(['v1'])
    const blob = videoFiles.get('v1')!
    expect(blob.type).toBe('video/quicktime')
    expect(await blob.text()).toBe('abc')
  })
})

describe('summarizeImport', () => {
  it('counts added, kept, missing and deleted videos', () => {
    const data = backupWith({
      hobbies: [],
      moves: [move('m1', ['v1', 'v2', 'v3']), move('m2', [])],
      videos: [meta('v1'), meta('v2'), meta('v3')],
    })
    expect(summarizeImport(data, new Set(['v1']), new Set(['v1', 'v2', 'v9']))).toEqual({
      hobbies: 0,
      moves: 2,
      paths: 0,
      videosAdded: 1,
      videosKept: 1,
      videosMissing: 1,
      videosDeleted: 1,
    })
  })
})

describe('applyImport', () => {
  beforeEach(seedDevice)

  it('data-only import keeps referenced device videos and deletes unreferenced ones', async () => {
    const { data, videoFiles } = await readBackupFiles([
      fileOf(zipSync({ 'data.json': json(backupWith({ videos: [meta('v1')] })) })),
    ])
    expect(summarizeImport(data, new Set(videoFiles.keys()), new Set(['v1', 'v2']))).toMatchObject(
      { videosAdded: 0, videosKept: 1, videosMissing: 0, videosDeleted: 1 },
    )
    await applyImport(data, videoFiles)
    expect((await db.videos.toArray()).map((v) => v.id)).toEqual(['v1'])
    expect(await videoText('v1')).toBe('one')
  })

  it('keeps a device video a move points to even if the backup lists no metadata for it', async () => {
    const data = backupWith({ moves: [move('m1', ['v1'])], videos: [] })
    expect(summarizeImport(data, new Set(), new Set(['v1', 'v2']))).toMatchObject({ videosDeleted: 1 })
    await applyImport(data, new Map())
    expect((await db.videos.toArray()).map((v) => v.id)).toEqual(['v1'])
    expect(await videoText('v1')).toBe('one')
  })

  it('replaces hobbies, categories, moves and paths', async () => {
    const { data, videoFiles } = await readBackupFiles([
      fileOf(zipSync({ 'data.json': json(backupWith({ videos: [meta('v1')] })) })),
    ])
    await applyImport(data, videoFiles)
    expect((await db.hobbies.toArray()).map((h) => h.id)).toEqual(['h1'])
    expect(await db.categories.count()).toBe(0)
    expect((await db.moves.toArray()).map((m) => m.id)).toEqual(['m1'])
    expect(await db.paths.count()).toBe(0)
  })

  it('full import adds videos from parts, overwrites device copies and replaces moves', async () => {
    const data = backupWith({
      exportId: 'full',
      moves: [move('m3', ['v1', 'v3'])],
      videos: [meta('v1', 'm3'), meta('v3', 'm3')],
    })
    const part1 = fileOf(
      zipSync({ 'data.json': json(data), 'videos/v1.mp4': [strToU8('new1'), { level: 0 }] }),
    )
    const part2 = fileOf(
      zipSync({ 'data.json': json(data), 'videos/v3.mp4': [strToU8('new3'), { level: 0 }] }),
    )
    const { data: read, videoFiles } = await readBackupFiles([part1, part2])
    await applyImport(read, videoFiles)
    expect((await db.moves.toArray()).map((m) => m.id)).toEqual(['m3'])
    expect((await db.videos.toArray()).map((v) => v.id).sort()).toEqual(['v1', 'v3'])
    expect(await videoText('v1')).toBe('new1')
    expect(await videoText('v3')).toBe('new3')
    const v3 = await db.videos.get('v3')
    expect(v3).toMatchObject({ moveId: 'm3', mimeType: 'video/mp4', fileName: 'v3.mp4' })
  })
})

describe('round trip with the real exporter', () => {
  async function seedReal(contents: string[]) {
    await db.hobbies.add({ id: 'h1', name: 'Salsa', order: 0, createdAt: 1 })
    const m = await createMove({ hobbyId: 'h1', name: 'Cross body' })
    const ids: string[] = []
    for (const [i, c] of contents.entries()) {
      ids.push((await addVideo(m.id, new Blob([c], { type: 'video/mp4' }), `clip${i}.mp4`)).id)
    }
    return { moveId: m.id, ids }
  }

  it('data-only export then import removes later changes and keeps videos intact', async () => {
    const { moveId, ids } = await seedReal(['aaaa', 'bbbb'])
    const file = await exportDataOnly()
    const extra = await createMove({ hobbyId: 'h1', name: 'Extra' })
    expect(await db.moves.count()).toBe(2)

    const { data, videoFiles } = await readBackupFiles([file])
    expect(videoFiles.size).toBe(0)
    await applyImport(data, videoFiles)

    expect((await db.moves.toArray()).map((m) => m.id)).toEqual([moveId])
    expect(await db.moves.get(extra.id)).toBeUndefined()
    expect(await videoText(ids[0])).toBe('aaaa')
    expect(await videoText(ids[1])).toBe('bbbb')
  })

  it('multi-part full export restores every video into an empty database', async () => {
    const contents = ['first-video', 'second-video', 'third-video']
    const { moveId, ids } = await seedReal(contents)
    const { total, buildPart } = await prepareFullExport(12)
    expect(total).toBeGreaterThanOrEqual(2)
    const parts: File[] = []
    for (let i = 0; i < total; i++) parts.push(await buildPart(i))

    await resetDb()
    const { data, videoFiles } = await readBackupFiles(parts)
    expect(summarizeImport(data, new Set(videoFiles.keys()), new Set())).toMatchObject({
      moves: 1,
      videosAdded: 3,
      videosKept: 0,
      videosMissing: 0,
      videosDeleted: 0,
    })
    await applyImport(data, videoFiles)

    expect((await db.moves.get(moveId))?.videoIds).toEqual(ids)
    for (const [i, id] of ids.entries()) {
      expect(await videoText(id)).toBe(contents[i])
      expect((await db.videos.get(id))?.blob.type).toBe('video/mp4')
    }
  })

  it('importing only part 1 of 2 leaves part-2 videos missing but referenced', async () => {
    const { moveId, ids } = await seedReal(['part-one-a', 'part-two-b'])
    const { total, buildPart } = await prepareFullExport(10)
    expect(total).toBe(2)
    const part1 = await buildPart(0)

    await resetDb()
    const { data, videoFiles } = await readBackupFiles([part1])
    expect(summarizeImport(data, new Set(videoFiles.keys()), new Set())).toMatchObject({
      videosAdded: 1,
      videosMissing: 1,
    })
    await applyImport(data, videoFiles)

    // Export orders videos by id (random UUIDs), so either video may be in part 1.
    expect(videoFiles.size).toBe(1)
    const [inPart1] = [...videoFiles.keys()]
    const inPart2 = ids.find((id) => id !== inPart1)!
    expect(ids).toContain(inPart1)
    expect((await db.moves.get(moveId))?.videoIds).toEqual(ids)
    expect(await videoText(inPart1)).toBe(ids[0] === inPart1 ? 'part-one-a' : 'part-two-b')
    expect(await db.videos.get(inPart2)).toBeUndefined()
    expect((await db.videos.toArray()).map((v) => v.id)).toEqual([inPart1])
  })
})
