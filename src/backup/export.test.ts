// @vitest-environment node
import { unzipSync } from 'fflate'
import { resetDb } from '../test/resetDb'
import { db } from '../data/db'
import { createMove } from '../data/moves'
import { addVideo } from '../data/videos'
import { getMeta } from '../data/meta'
import {
  buildBackupData,
  exportDataOnly,
  getLastExportAt,
  markExported,
  needsBackupReminder,
  prepareFullExport,
} from './export'
import { videoEntryName } from './format'

async function unzipFile(f: File) {
  return unzipSync(new Uint8Array(await f.arrayBuffer()))
}

async function seed(files: { name: string; content: string }[]) {
  await db.hobbies.add({ id: 'h1', name: 'Salsa', order: 0, createdAt: 1 })
  const move = await createMove({ hobbyId: 'h1', name: 'Cross body' })
  const ids: string[] = []
  for (const f of files) ids.push((await addVideo(move.id, new Blob([f.content]), f.name)).id)
  return { move, ids }
}

beforeEach(resetDb)

describe('export', () => {
  it('full export contains data.json and the video bytes', async () => {
    const { ids } = await seed([{ name: 'clip.mp4', content: 'abc' }])
    const { total, buildPart } = await prepareFullExport()
    expect(total).toBe(1)
    const file = await buildPart(0)
    expect(file.type).toBe('application/zip')
    expect(file.name).toMatch(/^hobby-skills-\d{4}-\d{2}-\d{2}-part1of1\.zip$/)
    const entries = await unzipFile(file)
    expect(Object.keys(entries).sort()).toEqual(['data.json', `videos/${ids[0]}.mp4`])
    const data = JSON.parse(new TextDecoder().decode(entries['data.json']))
    expect(data.schemaVersion).toBe(1)
    expect(data.moves).toHaveLength(1)
    expect(data.videos).toHaveLength(1)
    expect(data.videos[0]).not.toHaveProperty('blob')
    expect(new TextDecoder().decode(entries[`videos/${ids[0]}.mp4`])).toBe('abc')
  })

  it('data-only export has only data.json', async () => {
    await seed([{ name: 'clip.mp4', content: 'abc' }])
    const file = await exportDataOnly()
    expect(file.name).toMatch(/^hobby-skills-\d{4}-\d{2}-\d{2}-data\.zip$/)
    expect(Object.keys(await unzipFile(file))).toEqual(['data.json'])
  })

  it('splits into parts that share one data.json and cover every video once', async () => {
    const { ids } = await seed([
      { name: 'a.MOV', content: '1234' },
      { name: 'b', content: '5678' },
      { name: 'c.mp4', content: '90' },
    ])
    const { total, buildPart } = await prepareFullExport(5)
    expect(total).toBe(3)
    const all: string[] = []
    const exportIds = new Set<string>()
    for (let i = 0; i < total; i++) {
      const file = await buildPart(i)
      expect(file.name).toMatch(new RegExp(`part${i + 1}of3\\.zip$`))
      const entries = await unzipFile(file)
      exportIds.add(JSON.parse(new TextDecoder().decode(entries['data.json'])).exportId)
      all.push(...Object.keys(entries).filter((k) => k !== 'data.json'))
    }
    expect(exportIds.size).toBe(1)
    expect(all.sort()).toEqual(
      [`videos/${ids[0]}.mov`, `videos/${ids[1]}.mp4`, `videos/${ids[2]}.mp4`].sort(),
    )
  })

  it('buildPart throws for an out-of-range index', async () => {
    const { buildPart } = await prepareFullExport()
    await expect(buildPart(1)).rejects.toThrow()
    await expect(buildPart(-1)).rejects.toThrow()
  })

  it('buildBackupData gives a fresh exportId each time', async () => {
    const a = await buildBackupData()
    const b = await buildBackupData()
    expect(a.exportId).not.toBe(b.exportId)
  })

  it('exports do not mark exported; markExported does', async () => {
    await exportDataOnly()
    expect(await getMeta('lastExportAt')).toBeUndefined()
    await markExported()
    expect(typeof (await getLastExportAt())).toBe('number')
  })

  it('videoEntryName uses lowercased extension, falling back to .mp4', () => {
    const base = { id: 'x', moveId: 'm', mimeType: '', sizeBytes: 1, createdAt: 1 }
    expect(videoEntryName({ ...base, fileName: 'A.MOV' })).toBe('videos/x.mov')
    expect(videoEntryName({ ...base, fileName: 'noext' })).toBe('videos/x.mp4')
  })

  it('needsBackupReminder after 30 days', () => {
    const day = 86_400_000
    expect(needsBackupReminder(undefined, 0)).toBe(true)
    expect(needsBackupReminder(0, 30 * day)).toBe(false)
    expect(needsBackupReminder(0, 30 * day + 1)).toBe(true)
  })
})
