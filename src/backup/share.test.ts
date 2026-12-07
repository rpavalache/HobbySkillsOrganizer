import { saveFile } from './share'

const file = new File(['abc'], 'backup.zip', { type: 'application/zip' })

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'canShare')
  Reflect.deleteProperty(navigator, 'share')
})

describe('saveFile', () => {
  it('uses the share sheet when files can be shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    await saveFile(file)
    expect(share).toHaveBeenCalledWith({ files: [file] })
  })

  it('rethrows AbortError when the user cancels', async () => {
    const abort = new DOMException('cancelled', 'AbortError')
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', {
      value: vi.fn().mockRejectedValue(abort),
      configurable: true,
    })
    await expect(saveFile(file)).rejects.toBe(abort)
  })

  it('falls back to an anchor download', async () => {
    vi.useFakeTimers()
    const create = vi.fn().mockReturnValue('blob:x')
    const revoke = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: create, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revoke, configurable: true })
    let downloaded = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloaded = this.download
    })
    await saveFile(file)
    expect(create).toHaveBeenCalledWith(file)
    expect(downloaded).toBe('backup.zip')
    expect(revoke).not.toHaveBeenCalled()
    expect(document.querySelector('a[download]')).toBeNull()
    vi.advanceTimersByTime(60_000)
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })
})
