import { inflateSync } from 'fflate'

// Minimal zip reader driven by the central directory, so entries written with
// data descriptors (zero sizes in the local header) are read correctly and
// stored entries are returned as zero-copy Blob slices.

export interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  size: number
  localHeaderOffset: number
}

const EOCD_SIG = 0x06054b50
const CDH_SIG = 0x02014b50
const LFH_SIG = 0x04034b50
const EOCD_MIN = 22
const EOCD_SEARCH = EOCD_MIN + 0xffff
const ZIP64_MARK = 0xffffffff

async function readView(file: Blob, start: number, end: number): Promise<DataView> {
  if (start < 0 || end > file.size || end < start) throw new Error('Zip structure out of bounds')
  return new DataView(await file.slice(start, end).arrayBuffer())
}

export async function listZipEntries(file: Blob): Promise<ZipEntry[]> {
  if (file.size < EOCD_MIN) throw new Error('Not a zip file')
  const tailStart = Math.max(0, file.size - EOCD_SEARCH)
  const tail = await readView(file, tailStart, file.size)
  let eocd = -1
  for (let i = tail.byteLength - EOCD_MIN; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIG) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Not a zip file')

  const count = tail.getUint16(eocd + 10, true)
  const cdSize = tail.getUint32(eocd + 12, true)
  const cdOffset = tail.getUint32(eocd + 16, true)
  if (count === 0xffff || cdSize === ZIP64_MARK || cdOffset === ZIP64_MARK) {
    throw new Error('Zip64 is not supported')
  }
  if (cdOffset + cdSize > tailStart + eocd) throw new Error('Corrupt central directory')

  const cd = await readView(file, cdOffset, cdOffset + cdSize)
  const decoder = new TextDecoder()
  const entries: ZipEntry[] = []
  let p = 0
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== CDH_SIG) {
      throw new Error('Corrupt central directory')
    }
    const method = cd.getUint16(p + 10, true)
    const compressedSize = cd.getUint32(p + 20, true)
    const size = cd.getUint32(p + 24, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    const localHeaderOffset = cd.getUint32(p + 42, true)
    if (
      compressedSize === ZIP64_MARK ||
      size === ZIP64_MARK ||
      localHeaderOffset === ZIP64_MARK
    ) {
      throw new Error('Zip64 is not supported')
    }
    const nameStart = p + 46
    if (nameStart + nameLen > cd.byteLength) throw new Error('Corrupt central directory')
    const name = decoder.decode(
      new Uint8Array(cd.buffer, cd.byteOffset + nameStart, nameLen),
    )
    entries.push({ name, method, compressedSize, size, localHeaderOffset })
    p = nameStart + nameLen + extraLen + commentLen
  }
  return entries
}

export async function readEntryBlob(file: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const header = await readView(file, entry.localHeaderOffset, entry.localHeaderOffset + 30)
  if (header.getUint32(0, true) !== LFH_SIG) throw new Error('Corrupt local header')
  const dataStart =
    entry.localHeaderOffset + 30 + header.getUint16(26, true) + header.getUint16(28, true)
  const dataEnd = dataStart + entry.compressedSize
  if (dataEnd > file.size) throw new Error('Zip entry out of bounds')

  if (entry.method === 0) {
    if (entry.compressedSize !== entry.size) throw new Error('Corrupt stored entry')
    return file.slice(dataStart, dataEnd, type)
  }
  if (entry.method === 8) {
    const raw = new Uint8Array(await file.slice(dataStart, dataEnd).arrayBuffer())
    const inflated = inflateSync(raw)
    if (inflated.length !== entry.size) throw new Error('Corrupt deflated entry')
    return new Blob([inflated as BlobPart], { type })
  }
  throw new Error(`Unsupported compression method ${entry.method}`)
}
