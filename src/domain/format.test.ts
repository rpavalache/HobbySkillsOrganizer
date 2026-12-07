import { formatBytes } from './format'

describe('formatBytes', () => {
  it('formats with 1024-based units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(314572800)).toBe('300 MB')
    expect(formatBytes(5368709120)).toBe('5 GB')
  })
})
