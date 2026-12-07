// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { listZipEntries, readEntryBlob } from './zipReader'

function blobOf(bytes: Uint8Array): Blob {
  return new Blob([bytes as BlobPart])
}

describe('zipReader', () => {
  const text = 'hello hello hello hello hello hello hello'.repeat(20)
  const zip = zipSync({
    'data.json': [strToU8(text), { level: 6 }],
    'videos/abc.mp4': [strToU8('raw video bytes'), { level: 0 }],
  })

  it('lists entries from the central directory with sizes and methods', async () => {
    const entries = await listZipEntries(blobOf(zip))
    expect(entries.map((e) => e.name)).toEqual(['data.json', 'videos/abc.mp4'])
    const [deflated, stored] = entries
    expect(deflated.method).toBe(8)
    expect(deflated.size).toBe(text.length)
    expect(deflated.compressedSize).toBeLessThan(text.length)
    expect(stored.method).toBe(0)
    expect(stored.size).toBe(15)
    expect(stored.compressedSize).toBe(15)
  })

  it('reads a deflated entry and a stored entry', async () => {
    const file = blobOf(zip)
    const [deflated, stored] = await listZipEntries(file)
    expect(await (await readEntryBlob(file, deflated)).text()).toBe(text)
    const blob = await readEntryBlob(file, stored, 'video/mp4')
    expect(blob.type).toBe('video/mp4')
    expect(await blob.text()).toBe('raw video bytes')
  })

  it('throws for a non-zip blob', async () => {
    await expect(listZipEntries(new Blob(['hello']))).rejects.toThrow()
    await expect(listZipEntries(new Blob([]))).rejects.toThrow()
  })

  it('throws for a truncated zip', async () => {
    await expect(listZipEntries(blobOf(zip.slice(0, zip.length - 30)))).rejects.toThrow()
    await expect(listZipEntries(blobOf(zip.slice(10)))).rejects.toThrow()
  })

  it('throws for an unsupported compression method', async () => {
    const file = blobOf(zip)
    const [, stored] = await listZipEntries(file)
    await expect(readEntryBlob(file, { ...stored, method: 12 })).rejects.toThrow()
  })
})
